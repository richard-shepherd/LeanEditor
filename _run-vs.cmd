cd /d "%~dp0"
call npm run build:vscode
call code --extensionDevelopmentPath="%~dp0vscode" "D:\code\Lean\Scratchpad"
