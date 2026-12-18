cd /d "%~dp0"
call npm run build:vscode
call code --extensionDevelopmentPath="D:\code\LeanEditor\vscode" "D:\code\Lean\Scratchpad"
