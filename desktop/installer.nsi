Unicode true
Name "叠光 LumaSplice 0.4"
OutFile "${DEST}/LumaSplice-0.4-Windows-x64.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\LumaSplice"
SetCompressor /SOLID lzma
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
  SetOutPath "$INSTDIR"
  File "${DEST}/LumaSplice.exe"
  File "/oname=node.exe" "${NODE_WIN}"
  File "/oname=NODE-LICENSE" "${NOTICE}"
  File "${ROOT}/desktop/launch.js"
  !include "${DEST}/included.nsh"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  CreateShortCut "$SMPROGRAMS\LumaSplice.lnk" "$INSTDIR\LumaSplice.exe"
  CreateShortCut "$DESKTOP\LumaSplice.lnk" "$INSTDIR\LumaSplice.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LumaSplice" "DisplayName" "叠光 LumaSplice"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LumaSplice" "UninstallString" '"$INSTDIR\uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\LumaSplice.lnk"
  Delete "$DESKTOP\LumaSplice.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\LumaSplice"
  !include "${DEST}/installed.nsh"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR\web"
  RMDir "$INSTDIR"
SectionEnd
