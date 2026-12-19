use std::{
    io::{self, Read},
    process::{Child, Command, ExitStatus, Stdio},
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

const OUTPUT_LIMIT: u64 = 64 * 1024;
const CHECK_INTERVAL: Duration = Duration::from_millis(20);

struct Pending {
    child: Child,
    reader: Option<JoinHandle<io::Result<Vec<u8>>>>,
}

impl Pending {
    fn finished(&mut self) -> io::Result<Option<ExitStatus>> {
        let status = self.child.try_wait()?;
        Ok(status.filter(|_| self.reader.as_ref().is_none_or(JoinHandle::is_finished)))
    }
}

#[derive(Default)]
pub(super) struct Probe {
    pending: Option<Pending>,
}

impl Probe {
    pub(super) fn reap(&mut self) {
        if let Some(pending) = &mut self.pending
            && pending.finished().is_ok_and(|status| status.is_some())
        {
            self.pending = None;
        }
    }

    pub(super) fn run(
        &mut self,
        command: &mut Command,
        timeout: Duration,
    ) -> io::Result<Option<Vec<u8>>> {
        // A timed-out child or a descendant holding its pipe open must not
        // accumulate reader threads across retries.
        self.reap();
        if self.pending.is_some() {
            return Ok(None);
        }

        let mut child = command
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let stdout = child.stdout.take().expect("probe stdout is piped");
        let reader = thread::Builder::new()
            .name("gpu-probe-output".into())
            .spawn(move || {
                let mut output = Vec::new();
                stdout.take(OUTPUT_LIMIT + 1).read_to_end(&mut output)?;
                Ok(output)
            });
        let reader = match reader {
            Ok(reader) => reader,
            Err(error) => {
                let _ = child.kill();
                self.pending = Some(Pending {
                    child,
                    reader: None,
                });
                return Err(error);
            }
        };

        let pending = self.pending.insert(Pending {
            child,
            reader: Some(reader),
        });
        let deadline = Instant::now() + timeout;
        loop {
            match pending.finished() {
                Ok(Some(status)) => {
                    let pending = self.pending.take().expect("probe is pending");
                    let output = pending
                        .reader
                        .expect("probe reader is running")
                        .join()
                        .map_err(|_| io::Error::other("GPU probe reader failed"))??;
                    return Ok(
                        (status.success() && output.len() as u64 <= OUTPUT_LIMIT).then_some(output)
                    );
                }
                Ok(None) => {}
                Err(error) => {
                    let _ = pending.child.kill();
                    return Err(error);
                }
            }

            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                let _ = pending.child.kill();
                return Ok(None);
            }
            thread::sleep(remaining.min(CHECK_INTERVAL));
        }
    }
}

impl Drop for Probe {
    fn drop(&mut self) {
        if let Some(pending) = &mut self.pending {
            let _ = pending.child.kill();
            let _ = pending.child.try_wait();
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn a_hung_probe_times_out_and_the_next_query_can_succeed() {
        let mut probe = Probe::default();
        let start = Instant::now();
        let mut hung = Command::new("sh");
        hung.args(["-c", "exec sleep 5"]);
        assert!(
            probe
                .run(&mut hung, Duration::from_millis(50))
                .unwrap()
                .is_none()
        );
        assert!(start.elapsed() < Duration::from_secs(2));

        let deadline = Instant::now() + Duration::from_secs(2);
        while Instant::now() < deadline {
            let result = probe
                .run(
                    Command::new("sh").args(["-c", "printf ready"]),
                    Duration::from_millis(500),
                )
                .unwrap();
            if let Some(output) = result {
                assert_eq!(output, b"ready");
                return;
            }
            thread::sleep(CHECK_INTERVAL);
        }
        panic!("timed-out GPU probe did not allow a later query");
    }
}
