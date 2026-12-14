Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
Name "PolyVault"
OutFile "installers\PolyVault-Setup-${VERSION}-x64.exe"
RequestExecutionLevel user
SetCompressor /SOLID zlib
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "PolyVault"
VIAddVersionKey "FileDescription" "PolyVault desktop setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "PolyVault"
!define MUI_ICON "src/assets/app.ico"
!define MUI_UNICON "src/assets/app.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install PolyVault ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Close any open copies of PolyVault before continuing.$\r$\n$\r$\nSetup installs PolyVault for your Windows account and adds shortcuts to the desktop and Start menu.$\r$\n$\r$\nYour existing library and settings are kept."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\PolyVault.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Var registry
Var desktopLink
Var menuLink
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PolyVault"
!define CHECKDIR "$LOCALAPPDATA\Temp\PolyVault-Verify-${VERSION}"
!macro paths
  StrCpy $registry "${UNKEY}"
  StrCpy $desktopLink "$DESKTOP\PolyVault.lnk"
  StrCpy $menuLink "$SMPROGRAMS\PolyVault.lnk"
  ${If} $INSTDIR == "${CHECKDIR}"
    StrCpy $registry "${UNKEY}-Verify-${VERSION}"
    StrCpy $desktopLink "$INSTDIR\Desktop.lnk"
    StrCpy $menuLink "$INSTDIR\Menu.lnk"
  ${EndIf}
!macroend
Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\PolyVault"
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/OPDVERIFY" $1
  IfErrors +2
  StrCpy $INSTDIR "${CHECKDIR}"
  !insertmacro paths
FunctionEnd
Function un.onInit
  ${If} $INSTDIR != "$LOCALAPPDATA\Programs\PolyVault"
  ${AndIf} $INSTDIR != "${CHECKDIR}"
    Abort
  ${EndIf}
  !insertmacro paths
FunctionEnd
Section "PolyVault"
  SetOutPath "$INSTDIR"
  File /r "out\PolyVault-win32-x64\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$desktopLink" "$INSTDIR\PolyVault.exe"
  CreateShortcut "$menuLink" "$INSTDIR\PolyVault.exe"
  WriteRegStr HKCU "$registry" "DisplayName" "PolyVault"
  WriteRegStr HKCU "$registry" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "$registry" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "$registry" "DisplayIcon" "$INSTDIR\PolyVault.exe"
  WriteRegStr HKCU "$registry" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "$registry" "NoModify" 1
  WriteRegDWORD HKCU "$registry" "NoRepair" 1
SectionEnd
Section "Uninstall"
  ClearErrors
  Delete "$INSTDIR\PolyVault.exe"
  IfErrors 0 +3
  MessageBox MB_OK "Close PolyVault and run the uninstaller again." /SD IDOK
  Abort
  !include "out\remove.nsh"
  Delete "$desktopLink"
  Delete "$menuLink"
  DeleteRegKey HKCU "$registry"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
