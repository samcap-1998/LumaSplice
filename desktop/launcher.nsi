Unicode true
Name "叠光 LumaSplice"
OutFile "${DEST}/LumaSplice.exe"
RequestExecutionLevel user
SilentInstall silent
Section
  SetOutPath "$EXEDIR"
  nsExec::Exec '"$EXEDIR\node.exe" "$EXEDIR\launch.js"'
  Pop $0
  StrCmp $0 "0" +2
    MessageBox MB_OK "编辑器启动失败，请检查本机 4389 端口。"
SectionEnd
