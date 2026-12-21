$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Get-Capacity([long]$total, [long]$available) {
    @{
        total_bytes = $total
        used_bytes = [Math]::Max([long]0, $total - $available)
    }
}

function Get-CpuSample {
    $readings = @(Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Property Name, PercentProcessorTime -ErrorAction SilentlyContinue)
    if ($readings.Count -eq 0) {
        $readings = @(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Property Name, PercentProcessorTime -ErrorAction SilentlyContinue)
    }
    $total = $readings | Where-Object Name -eq '_Total' | Select-Object -First 1
    $cores = @($readings | Where-Object { $_.Name -match '^\d+(,\d+)?$' } | Sort-Object `
        @{ Expression = { [int]($_.Name -split ',')[0] } }, `
        @{ Expression = { [int]($_.Name -split ',')[-1] } } |
        ForEach-Object { [int]$_.PercentProcessorTime })
    @{
        usage_percent = if ($null -ne $total) { [int]$total.PercentProcessorTime } else { $null }
        logical_usage_percent = $cores
    }
}

function Get-Volumes {
    foreach ($drive in [System.IO.DriveInfo]::GetDrives()) {
        if ($drive.DriveType -ne 'Fixed' -or -not $drive.IsReady) { continue }
        try {
            @{ mount = $drive.Name; capacity = Get-Capacity $drive.TotalSize $drive.TotalFreeSpace }
        } catch [System.IO.IOException], [System.UnauthorizedAccessException] {
            continue
        }
    }
}

function Get-NetworkSample($now) {
    $elapsed = [Math]::Max(0.001, $now - $script:lastNetworkTime)
    $current = @{}
    foreach ($adapter in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($adapter.OperationalStatus -ne 'Up') { continue }
        try {
            $stats = $adapter.GetIPStatistics()
        } catch [System.Net.NetworkInformation.NetworkInformationException] {
            continue
        }
        $rx = [Math]::Max([long]0, $stats.BytesReceived)
        $tx = [Math]::Max([long]0, $stats.BytesSent)
        $current[$adapter.Id] = @{ rx = $rx; tx = $tx }
        $previous = $script:lastNetwork[$adapter.Id]
        @{
            name = $adapter.Name
            wifi = $adapter.NetworkInterfaceType -eq 'Wireless80211'
            received_bytes = $rx
            transmitted_bytes = $tx
            received_bytes_per_second = if ($previous) { [Math]::Max([long]0, $rx - $previous.rx) / $elapsed } else { 0 }
            transmitted_bytes_per_second = if ($previous) { [Math]::Max([long]0, $tx - $previous.tx) / $elapsed } else { 0 }
        }
    }
    $script:lastNetwork = $current
    $script:lastNetworkTime = $now
}

function Get-NvidiaSample($program) {
    if (-not $program) { return }
    $process = [System.Diagnostics.Process]::new()
    try {
        $process.StartInfo.FileName = $program.Source
        $process.StartInfo.Arguments = '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits'
        $process.StartInfo.UseShellExecute = $false
        $process.StartInfo.RedirectStandardOutput = $true
        $process.StartInfo.RedirectStandardError = $true
        $process.StartInfo.CreateNoWindow = $true
        [void]$process.Start()
        $output = $process.StandardOutput.ReadToEndAsync()
        [void]$process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit(1000)) {
            $process.Kill()
            return
        }
        if ($process.ExitCode -ne 0 -or -not $output.Wait(100)) { return }
        foreach ($line in ($output.Result -split '\r?\n')) {
            if ($line -notmatch '^(.+),([^,]*),([^,]*),([^,]*),([^,]*)$') { continue }
            $name = $Matches[1].Trim().Trim('"')
            if (-not $name) { continue }
            $usage = $Matches[2].Trim()
            $used = $Matches[3].Trim()
            $total = $Matches[4].Trim()
            $temperature = $Matches[5].Trim()
            @{
                name = $name
                usage_percent = if ($usage -match '^\d+$') { [int]$usage } else { $null }
                memory_used = if ($used -match '^\d+$') { [long]$used * 1MB } else { $null }
                memory_total = if ($total -match '^\d+$') { [long]$total * 1MB } else { $null }
                temperature_celsius = if ($temperature -match '^-?\d+$') { [int]$temperature } else { $null }
            }
        }
    } catch {
        return
    } finally {
        $process.Dispose()
    }
}

$computer = Get-CimInstance Win32_ComputerSystem -Property NumberOfLogicalProcessors
$processors = @(Get-CimInstance Win32_Processor -Property Name, Manufacturer, NumberOfCores)
$physicalCores = ($processors | Measure-Object -Property NumberOfCores -Sum).Sum
$architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$os = Get-CimInstance Win32_OperatingSystem
$hostInfo = @{
    name = [Environment]::MachineName
    os = $os.Caption
    kernel = $os.Version
    architecture = switch ($architecture) {
        'AMD64' { 'x86_64' }
        'ARM64' { 'aarch64' }
        default { $architecture }
    }
    cpu_model = if ($processors.Count) { $processors[0].Name } else { $null }
    cpu_vendor = if ($processors.Count) { $processors[0].Manufacturer } else { $null }
    physical_cores = if ($physicalCores) { [int]$physicalCores } else { $null }
    logical_cpus = [int]$computer.NumberOfLogicalProcessors
}
$nvidia = Get-Command nvidia-smi.exe -CommandType Application -ErrorAction SilentlyContinue
$clock = [System.Diagnostics.Stopwatch]::StartNew()
$lastNetwork = @{}
$lastNetworkTime = 0
$nextGpu = 0
$gpus = @()

while ($null -ne [Console]::In.ReadLine()) {
    $now = $clock.Elapsed.TotalSeconds
    if ($now -ge $nextGpu) {
        $gpus = @(Get-NvidiaSample $nvidia)
        if ($gpus.Count -eq 0) {
            $gpus = @(Get-CimInstance Win32_VideoController -Property Name -ErrorAction SilentlyContinue |
                Where-Object Name | ForEach-Object {
                    @{ name = $_.Name; usage_percent = $null; memory_used = $null; memory_total = $null; temperature_celsius = $null }
                })
        }
        $nextGpu = $now + 10
    }
    $os = Get-CimInstance Win32_OperatingSystem -Property LastBootUpTime, TotalVisibleMemorySize, FreePhysicalMemory, SizeStoredInPagingFiles, FreeSpaceInPagingFiles
    $sample = @{
        schema_version = 1
        collected_at = [DateTime]::UtcNow.ToString('o')
        uptime_seconds = [long][Math]::Max(0.0, [Math]::Floor(([DateTime]::Now - $os.LastBootUpTime).TotalSeconds))
        host = $hostInfo
        cpu = Get-CpuSample
        memory = @{
            ram = Get-Capacity ([long]$os.TotalVisibleMemorySize * 1KB) ([long]$os.FreePhysicalMemory * 1KB)
            swap = Get-Capacity ([long]$os.SizeStoredInPagingFiles * 1KB) ([long]$os.FreeSpaceInPagingFiles * 1KB)
        }
        storage = @(Get-Volumes)
        network = @(Get-NetworkSample $clock.Elapsed.TotalSeconds)
        gpus = $gpus
        sensors = @()
    }
    [Console]::WriteLine(($sample | ConvertTo-Json -Depth 6 -Compress))
}
