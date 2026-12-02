# Reads the Windows System Media Transport Controls session and prints one JSON line per change.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($op, [Type]$t) {
  $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op))
  if (-not $task.Wait(3000)) { return $null }
  $task.Result
}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastKey = ''
$lastCover = ''
$lastLine = ''
# Commands arrive on stdin, one per line: toggle | next | prev | seek <seconds>
# [Console]::In.ReadLineAsync() blocks synchronously in .NET Framework, so read the raw stream instead.
$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$pending = $stdin.ReadLineAsync()
# Windows' "current" session is whatever app touched media last (Snipping Tool, a muted browser tab, LINE...),
# so pick the session ourselves: one that is playing a real track wins, and we stick with the app we
# were following while it stays paused, instead of jumping to an app with nothing in it.
$followApp = ''
$titles = @{}
function Get-Title($sess) {
  $p = Await ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  if ($p) { return $p.Title } else { return '' }
}
function Pick-Session {
  if (-not $mgr) { return $null }
  $all = @($mgr.GetSessions())
  if ($all.Count -eq 0) { return $null }
  # Fast path: the app we follow is still playing (only reads the cheap playback status).
  $f = $all | Where-Object { $_.SourceAppUserModelId -eq $followApp -and [string]$_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Select-Object -First 1
  if ($f) { return $f }
  # Reading titles is slow, so only every ~3 s; in between keep the app we follow if it still exists.
  $script:slow++
  if ($followApp -and $script:slow % 4 -ne 0) {
    $f = $all | Where-Object { $_.SourceAppUserModelId -eq $followApp } | Select-Object -First 1
    if ($f) { return $f }
  }
  $withTitle = @($all | Where-Object { (Get-Title $_) })
  $playing = @($withTitle | Where-Object { [string]$_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' })
  $pick = $null
  if ($playing.Count) {
    $pick = $playing | Where-Object { $_.SourceAppUserModelId -eq $followApp } | Select-Object -First 1
    if (-not $pick) {
      $cur = $mgr.GetCurrentSession()
      $pick = $playing | Where-Object { $cur -and $_.SourceAppUserModelId -eq $cur.SourceAppUserModelId } | Select-Object -First 1
    }
    if (-not $pick) { $pick = $playing | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' } | Select-Object -First 1 }
    if (-not $pick) { $pick = $playing[0] }
  } else {
    $pick = $withTitle | Where-Object { $_.SourceAppUserModelId -eq $followApp } | Select-Object -First 1
    if (-not $pick) { $pick = $withTitle | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' } | Select-Object -First 1 }
    if (-not $pick -and $withTitle.Count) { $pick = $withTitle[0] }
  }
  if ($pick) { $script:followApp = $pick.SourceAppUserModelId }
  return $pick
}
$picked = $null
function Invoke-Command-Line([string]$cmd) {
  $sess = $script:picked; if (-not $sess) { $sess = Pick-Session }
  if (-not $sess) { return }
  $parts = $cmd.Trim().Split(' ')
  switch ($parts[0]) {
    'toggle' { $null = Await ($sess.TryTogglePlayPauseAsync()) ([bool]) }
    'next'   { $null = Await ($sess.TrySkipNextAsync()) ([bool]) }
    'prev'   { $null = Await ($sess.TrySkipPreviousAsync()) ([bool]) }
    'seek'   {
      $sec = [double]::Parse($parts[1], [Globalization.CultureInfo]::InvariantCulture)
      $null = Await ($sess.TryChangePlaybackPositionAsync([long]($sec * 10000000))) ([bool])
    }
  }
}
function Read-Cover($props) {
  if (-not $props -or -not $props.Thumbnail) { return '' }
  $rs = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  if (-not $rs) { return '' }
  # PowerShell 5.1 can't call WinRT interface members on the raw COM object; go through the interface type.
  $ira = [Windows.Storage.Streams.IRandomAccessStream]
  $size = [uint32]$ira.GetProperty('Size').GetValue($rs)
  if ($size -le 0) { return '' }
  $reader = New-Object Windows.Storage.Streams.DataReader($ira.GetMethod('GetInputStreamAt').Invoke($rs, @([uint64]0)))
  $n = Await ($reader.LoadAsync($size)) ([uint32])
  $bytes = New-Object byte[] $n
  $reader.ReadBytes($bytes)
  $mime = if ($bytes[0] -eq 0xFF) { 'image/jpeg' } else { 'image/png' }
  return "data:$mime;base64," + [Convert]::ToBase64String($bytes)
}
$recheck = 99
$tick = 0
while ($true) {
  $tick++
  if ($pending.IsCompleted) {
    $cmdLine = $pending.Result
    if ($cmdLine -eq $null) { exit }
    Invoke-Command-Line $cmdLine
    $pending = $stdin.ReadLineAsync()
    $tick = 7
  }
  if ($tick -lt 7) { Start-Sleep -Milliseconds 100; continue }
  $tick = 0
  $out = @{ title = ''; artist = ''; album = ''; app = ''; status = 'none'; position = 0; duration = 0 }
  $s = $null
  $s = Pick-Session
  $picked = $s
  if ($s) {
    $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $out.app = $s.SourceAppUserModelId
    if ($p) { $out.title = $p.Title; $out.artist = $p.Artist; $out.album = $p.AlbumTitle }
    $out.status = [string]$s.GetPlaybackInfo().PlaybackStatus
    $tl = $s.GetTimelineProperties()
    if ($tl) { $out.position = $tl.Position.TotalSeconds; $out.duration = ($tl.EndTime - $tl.StartTime).TotalSeconds; $out.updated = $tl.LastUpdatedTime.ToUnixTimeMilliseconds() }
    $key = "$($out.title)|$($out.artist)"
    if ($key -ne $lastKey) {
      $lastKey = $key
      $lastCover = Read-Cover $p
      $out.cover = $lastCover
      $out.newTrack = $true
      $recheck = 0
    } elseif ($recheck -lt 6) {
      # Players often publish the new title before the new artwork, so look at the thumbnail
      # again for a few seconds after a track change and send it if it changed.
      $recheck++
      if ($recheck -eq 1 -or $recheck -eq 3 -or $recheck -eq 6) {
        $c = Read-Cover $p
        if ($c -and $c -ne $lastCover) { $lastCover = $c; $out.cover = $c; $out.coverUpdate = $true }
      }
    }
  } else { $lastKey = '' }
  $line = $out | ConvertTo-Json -Compress
  $probe = "$($out.title)|$($out.artist)|$($out.status)|$([math]::Round($out.position))"
  if ($out.newTrack -or $out.coverUpdate -or $probe -ne $lastLine) { [Console]::WriteLine($line); [Console]::Out.Flush(); $lastLine = $probe }
  Start-Sleep -Milliseconds 100
}
