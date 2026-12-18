@echo off
setlocal
set "APP_ROOT=%~dp0"
set "APP_URL=http://127.0.0.1:8766/"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $node=Get-Command node -ErrorAction Stop; $root=$env:APP_ROOT; $url=$env:APP_URL; $ready=$false; try { $p=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if($p.Content -match 'Simulator Market Share Regional Rumah Sakit'){ $ready=$true } } catch {}; if(-not $ready){ Start-Process -FilePath $node.Source -ArgumentList 'server-imagegen.js' -WorkingDirectory $root -WindowStyle Hidden; for($i=0;$i -lt 20;$i++){ Start-Sleep -Milliseconds 500; try { $p=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if($p.Content -match 'Simulator Market Share Regional Rumah Sakit'){ $ready=$true; break } } catch {} } }; if(-not $ready){ throw 'Server ImageGen belum berjalan. Periksa Node.js dan port 8766.' }; Start-Process $url"
if errorlevel 1 pause
