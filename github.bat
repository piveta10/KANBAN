@echo off
setlocal
cd /d "%~dp0"

set "REPO_URL=https://github.com/piveta10/KANBAN"
set "TARGET_BRANCH=main"

git --version >nul 2>&1
if errorlevel 1 (
    echo Git nao foi encontrado. Instale o Git for Windows e tente novamente.
    exit /b 1
)

for %%F in (.env*) do (
    if exist "%%~fF" (
        if /I not "%%~nxF"==".env.example" (
            echo Arquivo de ambiente encontrado: %%~nxF
            echo Remova-o ou mantenha-o fora do repositorio antes de publicar.
            exit /b 1
        )
    )
)

if not exist ".git" (
    git init
    if errorlevel 1 exit /b 1
)

for /f "delims=" %%B in ('git branch --show-current 2^>nul') do set "CURRENT_BRANCH=%%B"
if /I not "%CURRENT_BRANCH%"=="%TARGET_BRANCH%" (
    git branch -M "%TARGET_BRANCH%"
    if errorlevel 1 exit /b 1
)

for /f "delims=" %%R in ('git remote get-url origin 2^>nul') do set "CURRENT_REMOTE=%%R"
if not defined CURRENT_REMOTE (
    git remote add origin "%REPO_URL%"
    if errorlevel 1 exit /b 1
) else if /I not "%CURRENT_REMOTE%"=="%REPO_URL%" (
    echo O remote origin existente nao corresponde ao repositorio esperado:
    echo %CURRENT_REMOTE%
    echo Esperado: %REPO_URL%
    echo Nenhum arquivo foi enviado.
    exit /b 1
)

git var GIT_AUTHOR_IDENT >nul 2>&1
if errorlevel 1 (
    echo Configure seu nome e email do Git antes de continuar.
    echo Exemplo: git config --global user.name "Seu nome"
    echo          git config --global user.email "seu-email"
    exit /b 1
)

git add -A
if errorlevel 1 exit /b 1

git --no-pager status --short
git --no-pager diff --cached --stat
git diff --cached --quiet
if not errorlevel 1 (
    echo Nao ha alteracoes para enviar.
    exit /b 0
)

echo.
echo ATENCAO: o repositorio GitHub e publico.
echo A confirmacao abaixo criara um commit e enviara os arquivos listados.
choice /C SN /N /M "Deseja continuar? [S/N] "
if errorlevel 2 (
    echo Cancelado. Nada foi enviado.
    exit /b 0
)

git commit -m "Publica versao de teste Vercel e Neon"
if errorlevel 1 exit /b 1

git push -u origin "%TARGET_BRANCH%"
if errorlevel 1 (
    echo O envio falhou. Nenhum push forcado foi executado.
    exit /b 1
)

echo Envio concluido para %REPO_URL% na branch %TARGET_BRANCH%.
endlocal
