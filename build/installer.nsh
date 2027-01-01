; Extra steps for the Windows installer (electron-builder includes this file by itself).

; The app runs the installer silently to update. That takes around half a minute with nothing on screen, and a silent
; installer can't say why it stopped either. So an update always shows the installer's small progress window. Doing it
; here rather than in the app covers updates from older versions too. Other silent installs (winget) stay silent.
!macro customInit
  ${if} ${isUpdated}
    SetSilent normal
  ${endIf}
!macroend

; Installing first removes the old version, which fails while one of its files is in use (a virus scan, a process that
; hasn't ended). The uninstaller then puts everything back, so the old version still works. electron-builder's own
; answer is to quit, which leaves nothing open: open the old version again instead.
!macro customUnInstallCheck
  ${if} ${errors}
    ; The old uninstaller couldn't be started at all. Carry on and install over the old version, as electron-builder does.
    DetailPrint `Uninstall was not successful. Not able to launch uninstaller!`
  ${elseIf} $R0 != 0
    ; With a window, the uninstall step has already asked to try again.
    ${if} ${Silent}
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed): $R0"
    ${endIf}
    ${if} ${isForceRun}
      ${StdUtils.ExecShellAsUser} $0 "$appExe" "open" "--updated"
    ${endIf}
    SetErrorLevel 2
    Quit
  ${endIf}
!macroend

; Starting the new version for the first time can take 10 seconds, while Windows scans it, and electron-builder hides
; this window before it starts the app. So start the app from here and keep the window until the app's own is there.
!macro customInstall
  ${if} ${isUpdated}
  ${andIf} ${isForceRun}
    ; Without this the app would open behind other windows.
    System::Call 'user32::AllowSetForegroundWindow(i -1)'
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "--updated"
    ; 20 seconds at most.
    ${ForEach} $R1 1 200 + 1
      Sleep 100
      StrCpy $1 0
      ${Do}
        FindWindow $1 "Chrome_WidgetWin_1" "${PRODUCT_NAME}" "" $1
        ${if} $1 == 0
          ${ExitDo}
        ${endIf}
        System::Call 'user32::IsWindowVisible(p r1) i .r2'
        ${if} $2 != 0
          !insertmacro quitSuccess
        ${endIf}
      ${Loop}
    ${Next}
    !insertmacro quitSuccess
  ${endIf}
!macroend
