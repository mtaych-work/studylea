#StudyLea general coding guidelines

## General Guidelines
* Do not use any Linux or Unix commands as the platform is a Windows platform. 
* avoid unnecessary complexity and repeated code.
* always add history notes and changes at the start of each source code if code are added or modified.
* handle errors gracefully. 
* always add comments for code body and function headers.
* Always review and highlight potential security risk in any of the code designs. 
* Do not immediately make changes unless the user approved the changes.
* For new features or changes or bug fixes, if there is an existing branch, do not spin off any other branches unless requested by user. 
* When codes are finally tested and ready to commit and merge to production, review and highlight if there are any other branches, uncommitted code still pending. 
* After GitHub codes are checked in, merged to main and all completed. Ask user if ok to delete merged branch. 

# Windows Development Environment — Mandatory Instructions

## 1. Operating System and Shell

The development environment is:

- Operating System: Windows 11
- Terminal: Windows PowerShell
- Shell preference: PowerShell 7, or Windows PowerShell 5.1 where necessary.
- Editor: Visual Studio Code.
- Project: Studylea.

**MANDATORY RULE: Use Windows PowerShell commands and syntax for all terminal operations.**

Do not assume the environment is Linux, Unix, macOS, WSL or Git Bash.

## 2. Prohibited Shell Commands

Do not use Linux or Unix commands, including:

- `ls`
- `cat`
- `grep`
- `find`
- `rm`
- `cp`
- `mv`
- `touch`
- `chmod`
- `chown`
- `sudo`
- `pwd` (use `Get-Location`)
- `which` (use `Get-Command`)
- `export`
- `unset`

Do not use Bash shell scripts or Unix-specific shell syntax.

Do not use Linux paths such as `/home/user/project`.

Use Windows paths and PowerShell-compatible syntax.

## 3. Preferred PowerShell Equivalents

Use these PowerShell commands:

| Task | PowerShell command |
|---|---|
| List files | `Get-ChildItem` |
| Display file content | `Get-Content` |
| Search file content | `Select-String` |
| Find files | `Get-ChildItem -Recurse` |
| Delete files | `Remove-Item` |
| Copy files | `Copy-Item` |
| Move files | `Move-Item` |
| Create directory | `New-Item -ItemType Directory` |
| Create file | `New-Item -ItemType File` |
| Current directory | `Get-Location` |
| Find executable | `Get-Command` |
| Set environment variable | `$env:VARIABLE = "value"` |
| Remove environment variable | `Remove-Item Env:VARIABLE` |

## 4. Command Chaining

Use PowerShell-compatible command separators.

Prefer separate terminal commands or use semicolons when appropriate.

Do not use Bash-specific operators, pipelines or syntax.

Ensure commands are compatible with the installed PowerShell version.

## 5. File and Directory Paths

Always use Windows-compatible paths.

Examples:

- `D:\Workspace\GitHub\studylea`
- `D:\Workspace\GitHub\studylea\prisma`
- `D:\Workspace\GitHub\studylea\src`

Use PowerShell-compatible path handling.

## 6. Application Development

For this project:

- Use the existing Next.js architecture.
- Use the existing Prisma ORM implementation.
- Use the existing PostgreSQL database configuration.
- Follow existing project conventions.
- Do not introduce unnecessary dependencies.

Use Windows-compatible commands for:

- npm
- npx
- Prisma
- Git
- PostgreSQL
- Node.js
- Testing and builds.

## 7. Database Safety

Before executing any database operation:

1. Verify the active database connection.
2. Confirm that the target is the development database.
3. Never assume `.env.local` is the active configuration.
4. Never expose credentials or secrets.
5. Do not modify production data.
6. Do not execute destructive operations without explicit approval.

## 8. Before Executing Terminal Commands

Before executing a terminal command:

1. Ensure it is valid PowerShell syntax.
2. Ensure it is compatible with Windows.
3. Check whether it could modify or delete data.
4. Prefer PowerShell built-in cmdlets when available.
5. If a command is only available on Linux or Unix, find a Windows-compatible alternative.

If a task genuinely requires WSL, Bash or another non-PowerShell environment, stop and explain why before using it.

**These instructions apply to every Agent task in this workspace.**





