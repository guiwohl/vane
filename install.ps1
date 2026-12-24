# Global installer for a Claude Code mod that lives at %USERPROFILE%\.claude\mods\<name>.
# The Windows counterpart of install.sh: same actions, flags and safety checks.
# Runs on Windows PowerShell 5.1, which every supported Windows ships. PowerShell 7
# hands over to it, because its JSON reader rewrites dates.
# Keep this file ASCII: 5.1 reads a file without a BOM in the local code page.

if ($PSVersionTable.PSVersion.Major -gt 5) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath @args
  exit $LASTEXITCODE
}

$ErrorActionPreference = 'Stop'

# ---- configuration: set once, before publishing --------------------------
$RepoSlug = 'guiwohl/vane'
$RepoUrl = if ($env:VANE_REPO_URL) { $env:VANE_REPO_URL } else { "https://github.com/$RepoSlug.git" }
# $Name must equal "name" in the root .claude-plugin/marketplace.json; $Plugin names this folder's plugin in it.
$Name = 'vane'
$Plugin = 'vane'
# ---------------------------------------------------------------------------

$PluginKey = "$Plugin@$Name"
$JsonDepth = 100
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$DryRun = $false
$AssumeYes = $false
$Action = ''

function Say([string]$Text) { Write-Host $Text }
function Note([string]$Text) { if ($DryRun) { Say "[dry-run] would: $Text" } else { Say $Text } }
function Die([string]$Text) { [Console]::Error.WriteLine("error: $Text"); exit 1 }

function Show-Usage {
  Say @"
Usage: install.ps1 [--dry-run] [--yes] <install|update|remove>

  install   clone $RepoSlug to ~\.claude\mods\$Name and enable it in ~\.claude\settings.json
  update    fast-forward the checkout from origin; refuses on local changes or divergence
  remove    disable it in ~\.claude\settings.json and delete the checkout (asks first)

  --dry-run   print every action, change nothing
  --yes       skip the confirmation prompt of 'remove'

Only ~\.claude and the checkout are touched, never a project, from any directory.
"@
}

foreach ($argument in $args) {
  if ($argument -ceq '--dry-run') { $DryRun = $true }
  elseif ($argument -cin '--yes', '-y') { $AssumeYes = $true }
  elseif ($argument -cin '-h', '--help') { Show-Usage; exit 0 }
  elseif ($argument -cin 'install', 'update', 'remove') {
    if ($Action) { Die 'give exactly one of install, update, remove' }
    $Action = $argument
  }
  else { Show-Usage; Die "unknown argument: $argument" }
}
if (-not $Action) { Show-Usage; exit 2 }

# ---- environment ----------------------------------------------------------

# VANE_CLAUDE_DIR exists so the script can be exercised against a copy of the settings.
$ClaudeDir = if ($env:VANE_CLAUDE_DIR) { $env:VANE_CLAUDE_DIR } else { Join-Path $env:USERPROFILE '.claude' }
if ($ClaudeDir -notmatch '^([A-Za-z]:[\\/]|\\\\)') { Die 'VANE_CLAUDE_DIR must be an absolute path' }
if (-not (Test-Path -LiteralPath $ClaudeDir -PathType Container)) {
  Die "$ClaudeDir does not exist: Claude Code has not run on this machine yet"
}
$Settings = Join-Path $ClaudeDir 'settings.json'
$ModsDir = Join-Path $ClaudeDir 'mods'
$Checkout = Join-Path $ModsDir $Name
if (-not (Get-Command git -CommandType Application -ErrorAction SilentlyContinue)) {
  Die 'git is required and was not found on PATH. Nothing was changed.'
}
foreach ($variable in 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR') {
  Remove-Item "Env:$variable" -ErrorAction SilentlyContinue
}

# Nothing below may depend on the caller's directory, and a folder in use cannot be deleted.
Set-Location -LiteralPath $env:SystemRoot
[Environment]::CurrentDirectory = $env:SystemRoot

# Windows PowerShell turns redirected native stderr into errors, hence the local preference.
function Invoke-Git([string[]]$GitArgs, [switch]$Quiet) {
  $ErrorActionPreference = 'Continue'
  if ($Quiet) { & git -C $Checkout @GitArgs 2>$null } else { & git -C $Checkout @GitArgs }
}

# ---- JSON layer: the only place settings.json is parsed or written -------

function Read-JsonObject([string]$Path) {
  $data = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($Path, $Utf8))
  if ($data -isnot [System.Management.Automation.PSCustomObject]) { throw 'top level is not a JSON object' }
  return $data
}

function Get-Value($Object, [string]$Key) {
  if ($null -eq $Object) { return $null }
  $property = $Object.PSObject.Properties[$Key]
  if ($null -eq $property) { return $null }
  return $property.Value
}

function Get-Section($Data, [string]$Key) {
  $section = Get-Value $Data $Key
  if ($null -ne $section -and $section -isnot [System.Management.Automation.PSCustomObject]) {
    throw "$Key is not a JSON object"
  }
  return $section
}

function Set-Entry($Data, [string]$Section, [string]$Key, $Value) {
  if ($null -eq (Get-Section $Data $Section)) {
    $Data | Add-Member -Force -NotePropertyName $Section -NotePropertyValue ([PSCustomObject]@{})
  }
  $Data.$Section | Add-Member -Force -NotePropertyName $Key -NotePropertyValue $Value
}

function Remove-Entry($Data, [string]$Section, [string]$Key) {
  $entries = Get-Section $Data $Section
  if ($null -ne $entries) { $entries.PSObject.Properties.Remove($Key) }
  if ($null -eq $entries -or @($entries.PSObject.Properties).Count -eq 0) {
    $Data.PSObject.Properties.Remove($Section)
  }
}

function ConvertTo-CompactJson($Data) {
  return ConvertTo-Json -InputObject $Data -Depth $JsonDepth -Compress
}

# 5.1 aligns by column and escapes < > & ' ; this prints plain two-space JSON.
function Format-Json([string]$Compact) {
  $out = New-Object System.Text.StringBuilder
  $level = 0
  $token = '"(?:[^"\\]|\\.)*"|\{\}|\[\]|[{}\[\],:]|[^{}\[\],:"]+'
  foreach ($match in [regex]::Matches($Compact, $token)) {
    $text = $match.Value
    if ($text -eq '{' -or $text -eq '[') {
      $level++
      [void]$out.Append($text + "`n" + ('  ' * $level))
    } elseif ($text -eq '}' -or $text -eq ']') {
      $level--
      [void]$out.Append("`n" + ('  ' * $level) + $text)
    } elseif ($text -eq ',') {
      [void]$out.Append(",`n" + ('  ' * $level))
    } elseif ($text -eq ':') {
      [void]$out.Append(': ')
    } else {
      [void]$out.Append([regex]::Replace($text, '(?<!\\)((?:\\\\)*)\\u00(3c|3e|26|27)', {
            param($found)
            $found.Groups[1].Value + [char][Convert]::ToInt32($found.Groups[2].Value, 16)
          }))
    }
  }
  return $out.ToString() + "`n"
}

function Get-RestOf($Data) {
  $copy = ConvertFrom-Json -InputObject (ConvertTo-CompactJson $Data)
  Remove-Entry $copy 'extraKnownMarketplaces' $Name
  Remove-Entry $copy 'enabledPlugins' $PluginKey
  return ConvertTo-CompactJson $copy
}

function Resolve-Link([string]$Path) {
  $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  while ($null -ne $item -and $item.LinkType -eq 'SymbolicLink') {
    $target = @($item.Target)[0]
    $Path = if ([IO.Path]::IsPathRooted($target)) { $target } else { Join-Path (Split-Path $Path) $target }
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  }
  return $Path
}

function Get-SettingsState {
  $state = @{ Known = $false; Kind = ''; Path = ''; HasPlugin = $false; IsEnabled = $false }
  if (-not (Test-Path -LiteralPath $Settings)) { return $state }
  try {
    $data = Read-JsonObject $Settings
    $entry = Get-Value (Get-Section $data 'extraKnownMarketplaces') $Name
    $plugins = Get-Section $data 'enabledPlugins'
  } catch {
    Die "$Settings is not a valid JSON object, or has keys that differ only in case. Fix it by hand first. Nothing was changed."
  }
  if ($null -ne $entry) {
    $source = Get-Value $entry 'source'
    $state.Known = $true
    $state.Kind = [string](Get-Value $source 'source')
    $state.Path = [string](Get-Value $source 'path')
  }
  if ($null -ne $plugins -and $null -ne $plugins.PSObject.Properties[$PluginKey]) {
    $state.HasPlugin = $true
    $state.IsEnabled = $true -eq (Get-Value $plugins $PluginKey)
  }
  return $state
}

function Test-OwnMarketplace($State) {
  return $State.Known -and $State.Kind -eq 'directory' -and $State.Path -eq $Checkout
}

function Update-Settings([scriptblock]$Change) {
  $real = Resolve-Link $Settings
  $exists = Test-Path -LiteralPath $real
  $temporary = "$real.$PID.tmp"
  try {
    $data = if ($exists) { Read-JsonObject $real } else { [PSCustomObject]@{} }
    $before = Get-RestOf $data
    & $Change $data
    [IO.File]::WriteAllText($temporary, (Format-Json (ConvertTo-CompactJson $data)), $Utf8)
    if ((Get-RestOf (Read-JsonObject $temporary)) -cne $before) {
      throw 'new settings.json would change keys other than ours'
    }
    if ($exists) {
      $backup = "$real.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
      if (Test-Path -LiteralPath $backup) { $backup = "$backup-$PID" }
      [IO.File]::Replace($temporary, $real, $backup)
      Say "Backed up settings to $backup"
    } else {
      [IO.File]::Move($temporary, $real)
    }
  } catch {
    Remove-Item -LiteralPath $temporary -Force -ErrorAction SilentlyContinue
    Die "could not update settings.json: $($_.Exception.Message). Original left untouched."
  }
  Say "Updated $real"
}

# ---- checkout helpers ----------------------------------------------------

function Test-CheckoutRoot {
  if (-not (Test-Path -LiteralPath $Checkout -PathType Container)) { return $false }
  $prefix = Invoke-Git 'rev-parse', '--show-prefix' -Quiet
  return $LASTEXITCODE -eq 0 -and -not $prefix
}

function Get-DirtyFiles {
  $files = Invoke-Git '--no-optional-locks', 'status', '--short', '--untracked-files=no'
  if ($LASTEXITCODE -ne 0) { Die "git status failed in $Checkout. Nothing was changed." }
  return $files
}

function Get-UnpushedCount {
  $commits = Invoke-Git 'log', '--branches', '--not', '--remotes', '--oneline'
  if ($LASTEXITCODE -ne 0) { Die "git log failed in $Checkout. Nothing was changed." }
  return @($commits).Count
}

function Test-Manifest {
  try {
    $manifest = Read-JsonObject (Join-Path $Checkout '.claude-plugin\marketplace.json')
    return $manifest.name -ceq $Name -and @($manifest.plugins | ForEach-Object { $_.name }) -ccontains $Plugin
  } catch {
    return $false
  }
}

# Renaming fails while any program uses the folder, so this finds out before anything changes.
function Assert-NotInUse {
  $probe = "$Checkout.removing-$PID"
  try {
    [IO.Directory]::Move($Checkout, $probe)
    [IO.Directory]::Move($probe, $Checkout)
  } catch {
    if (Test-Path -LiteralPath $probe) { Die "$Checkout was left renamed as $probe. Rename it back and rerun." }
    Die "$Checkout is in use. Leave that folder in every terminal, close Claude Code and rerun. Nothing was changed."
  }
}

# Remove-Item -Recurse in 5.1 can follow a junction and empty its target; this removes only the link.
function Remove-Tree([IO.DirectoryInfo]$Folder) {
  if (-not ($Folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    foreach ($file in $Folder.GetFiles()) {
      $file.Attributes = [IO.FileAttributes]::Normal
      $file.Delete()
    }
    foreach ($child in $Folder.GetDirectories()) { Remove-Tree $child }
    $Folder.Attributes = [IO.FileAttributes]::Directory
  }
  $Folder.Delete()
}

function Remove-Checkout {
  try {
    Remove-Tree (New-Object IO.DirectoryInfo($Checkout))
  } catch {
    Die "could not delete all of ${Checkout}: $($_.Exception.Message). The mod is already disabled; delete that folder by hand."
  }
  Say "Deleted $Checkout"
}

function Show-Finish {
  Say ''
  Say 'Run /reload-plugins in Claude Code, or restart it, to pick this up.'
}

# ---- operations -----------------------------------------------------------

function Install-Mod {
  $state = Get-SettingsState
  $isOwn = Test-OwnMarketplace $state
  if ($state.Known -and -not $isOwn) {
    Die "settings.json already has a marketplace '$Name' pointing at '$($state.Path)'. Remove or rename that entry by hand; nothing was changed."
  }

  if (Test-Path -LiteralPath $Checkout) {
    if (-not (Test-CheckoutRoot)) {
      Die "$Checkout exists but is not a git checkout. Move it away and rerun. Nothing was changed."
    }
    Say "Checkout already present at $Checkout; leaving it untouched."
    if (@(Get-DirtyFiles).Count -gt 0) { Say 'It has uncommitted changes. They are kept.' }
  } else {
    Note "create $ModsDir and git clone $RepoUrl $Checkout"
    if (-not $DryRun) {
      [void](New-Item -ItemType Directory -Force -Path $ModsDir)
      & git clone --quiet -- $RepoUrl $Checkout
      if ($LASTEXITCODE -ne 0) { Die 'git clone failed. Nothing in settings.json was changed.' }
      if (-not (Test-Manifest)) {
        Die "the clone has no .claude-plugin/marketplace.json naming '$Plugin'. The checkout is at $Checkout; settings.json was not changed."
      }
    }
  }

  if ($isOwn -and $state.IsEnabled) {
    Say "settings.json already enables $PluginKey; not touching it."
  } else {
    Note "add extraKnownMarketplaces.$Name (directory $Checkout) and enabledPlugins[`"$PluginKey`"] = true in $Settings (backup first)"
    if (-not $DryRun) {
      Update-Settings {
        param($data)
        $entry = Get-Value (Get-Section $data 'extraKnownMarketplaces') $Name
        if ($null -eq $entry) { $entry = [PSCustomObject]@{} }
        $source = [PSCustomObject][ordered]@{ source = 'directory'; path = $Checkout }
        $entry | Add-Member -Force -NotePropertyName 'source' -NotePropertyValue $source
        Set-Entry $data 'extraKnownMarketplaces' $Name $entry
        Set-Entry $data 'enabledPlugins' $PluginKey $true
      }
    }
  }
  if (-not $DryRun) { Show-Finish }
}

function Update-Mod {
  if (-not (Test-CheckoutRoot)) { Die "no git checkout at $Checkout. Run: install.ps1 install" }
  [void](Invoke-Git 'remote', 'get-url', 'origin' -Quiet)
  if ($LASTEXITCODE -ne 0) { Die "the checkout has no 'origin' remote" }

  $dirty = @(Get-DirtyFiles)
  if ($dirty.Count -gt 0) {
    $dirty | ForEach-Object { Say $_ }
    Die "the checkout has uncommitted changes (listed above). Nothing was changed.
Keep them with:    git -C `"$Checkout`" commit -am `"my changes`"
or set them aside: git -C `"$Checkout`" stash
then run update again."
  }
  $branch = Invoke-Git 'symbolic-ref', '--quiet', '--short', 'HEAD' -Quiet
  if ($LASTEXITCODE -ne 0) {
    Die "the checkout is on a detached HEAD. Run: git -C `"$Checkout`" switch <branch>, then update again."
  }
  [void](Invoke-Git 'rev-parse', '--verify', '--quiet', '@{u}' -Quiet)
  if ($LASTEXITCODE -ne 0) {
    Die "branch '$branch' tracks no upstream. Run: git -C `"$Checkout`" branch --set-upstream-to=origin/$branch"
  }

  if ($DryRun) {
    Note "git -C $Checkout fetch origin, then fast-forward '$branch' with --ff-only (refuses if diverged)"
    return
  }

  Invoke-Git 'fetch', '--quiet', 'origin'
  if ($LASTEXITCODE -ne 0) { Die 'git fetch failed. Nothing was changed.' }
  $counts = Invoke-Git 'rev-list', '--left-right', '--count', 'HEAD...@{u}'
  if ($LASTEXITCODE -ne 0) { Die 'could not compare with origin. Nothing was changed.' }
  $ahead, $behind = $counts -split '\s+' | ForEach-Object { [int]$_ }

  if ($ahead -gt 0 -and $behind -gt 0) {
    Die "'$branch' has diverged: $ahead local commit(s) and $behind new upstream commit(s). Nothing was changed.
Replay your commits on top of upstream: git -C `"$Checkout`" rebase
or merge them:                           git -C `"$Checkout`" merge
then run update again, or skip updating."
  }
  if ($behind -eq 0) {
    Say 'Already up to date.'
    if ($ahead -gt 0) { Say "(You have $ahead local commit(s) not on origin; they are untouched.)" }
  } else {
    $old = Invoke-Git 'rev-parse', '--short', 'HEAD'
    Invoke-Git 'merge', '--quiet', '--ff-only', '@{u}'
    if ($LASTEXITCODE -ne 0) {
      Die "fast-forward failed. Nothing was lost; inspect with: git -C `"$Checkout`" status"
    }
    $new = Invoke-Git 'rev-parse', '--short', 'HEAD'
    Say "Updated $old -> $new ($behind commit(s))."
  }

  $state = Get-SettingsState
  if (-not ((Test-OwnMarketplace $state) -and $state.IsEnabled)) {
    Say "Note: $PluginKey is not enabled in settings.json. Run: install.ps1 install"
  }
  Show-Finish
}

function Confirm-Remove([bool]$HasCheckout) {
  $dirty = if ($HasCheckout) { @(Get-DirtyFiles).Count } else { 0 }
  $unpushed = if ($HasCheckout) { Get-UnpushedCount } else { 0 }
  Say 'This will:'
  Say "  - remove extraKnownMarketplaces.$Name and enabledPlugins[`"$PluginKey`"] from $Settings"
  Say "  - delete $Checkout"
  Say 'Any local modifications in that folder are deleted with it and cannot be recovered.'
  if ($dirty -gt 0) { Say "  ! $dirty file(s) with uncommitted changes would be lost." }
  if ($unpushed -gt 0) { Say "  ! $unpushed local commit(s) that are not on any remote would be lost." }
  if ($AssumeYes) { return }
  if ([Console]::IsInputRedirected) { Die 'not a terminal, so I cannot ask. Rerun with --yes to confirm.' }
  if ((Read-Host 'Type "yes" to continue') -cne 'yes') { Die 'aborted; nothing was changed.' }
}

function Remove-Mod {
  $state = Get-SettingsState
  $isOwn = Test-OwnMarketplace $state
  $hasCheckout = Test-Path -LiteralPath $Checkout
  if ($state.Known -and -not $isOwn) {
    Say "Leaving extraKnownMarketplaces.$Name alone: it points at '$($state.Path)', not at this checkout."
  }
  if (-not $hasCheckout -and -not $isOwn -and -not $state.HasPlugin) {
    Say 'Nothing to remove.'
    return
  }
  if ($hasCheckout -and -not (Test-CheckoutRoot)) {
    Die "$Checkout is not a git checkout; refusing to delete it. Nothing was changed."
  }

  if ($DryRun) {
    Note "ask for confirmation (local modifications in $Checkout would be lost)"
  } else {
    Confirm-Remove $hasCheckout
    if ($hasCheckout) { Assert-NotInUse }
  }

  if ($isOwn -or $state.HasPlugin) {
    Note "remove the $PluginKey entries from $Settings (backup first)"
    if (-not $DryRun) {
      Update-Settings {
        param($data)
        if ($isOwn) { Remove-Entry $data 'extraKnownMarketplaces' $Name }
        if ($state.HasPlugin) { Remove-Entry $data 'enabledPlugins' $PluginKey }
      }
    }
  }
  if ($hasCheckout) {
    Note "delete $Checkout"
    if (-not $DryRun) { Remove-Checkout }
  }
  if (-not $DryRun) { Show-Finish }
}

if ($DryRun) { Say "[dry-run] nothing will be changed. Claude dir $ClaudeDir" }
switch ($Action) {
  'install' { Install-Mod }
  'update' { Update-Mod }
  'remove' { Remove-Mod }
}
exit 0
