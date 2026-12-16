@echo off
setlocal
chcp 65001 >nul
title ChatTree
echo [ChatTree] 正在检查启动环境...
pushd "%~dp0" || goto folder
if not exist "serve.cjs" goto missing
if not exist "chat.cjs" goto missing
if not exist "providers.cjs" goto missing
if not exist "web\dist\index.html" goto missing
if not exist "web\dist\assets\index-*.js" goto missing
set "CT_NODE=node.exe"
where node.exe >nul 2>&1
if errorlevel 1 set "CT_NODE=%ProgramFiles%\nodejs\node.exe"
"%CT_NODE%" --version || goto runtime
echo 正在启动本地服务，请保持本窗口打开。
"%CT_NODE%" "%CD%\serve.cjs"
goto finish
:runtime
echo 未找到可用的 Node.js，请安装 Node.js LTS 后重试。
goto finish
:missing
echo 文件不完整。请下载 Windows 预构建版，右键选择全部解压后再运行。
echo 请检查 serve.cjs、chat.cjs、providers.cjs 和 web\dist 文件夹。
goto finish
:folder
echo 无法打开程序目录，请解压到本地文件夹。
pause
exit /b 1
:finish
popd
pause
