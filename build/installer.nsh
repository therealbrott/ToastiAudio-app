; Lists ToastiAudio under Windows' Default apps. It does not take over any file type by itself.
!macro toastiTypes DO
  !insertmacro ${DO} "mp3"
  !insertmacro ${DO} "flac"
  !insertmacro ${DO} "wav"
  !insertmacro ${DO} "m4a"
  !insertmacro ${DO} "aac"
  !insertmacro ${DO} "ogg"
  !insertmacro ${DO} "opus"
  !insertmacro ${DO} "wma"
  !insertmacro ${DO} "aiff"
  !insertmacro ${DO} "aif"
  !insertmacro ${DO} "ape"
  !insertmacro ${DO} "wv"
  !insertmacro ${DO} "m3u"
  !insertmacro ${DO} "m3u8"
  !insertmacro ${DO} "pls"
  !insertmacro ${DO} "xspf"
!macroend
!macro toastiAdd EXT
  WriteRegStr HKCU "Software\ToastiAudio\Capabilities\FileAssociations" ".${EXT}" "ToastiAudio.Music"
  WriteRegStr HKCU "Software\Classes\.${EXT}\OpenWithProgids" "ToastiAudio.Music" ""
!macroend
!macro toastiDrop EXT
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "ToastiAudio.Music"
!macroend

!macro customInstall
  WriteRegStr HKCU "Software\Classes\ToastiAudio.Music" "" "Music"
  WriteRegStr HKCU "Software\Classes\ToastiAudio.Music\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\ToastiAudio.Music\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\ToastiAudio\Capabilities" "ApplicationName" "ToastiAudio"
  WriteRegStr HKCU "Software\ToastiAudio\Capabilities" "ApplicationDescription" "Plays music files, YouTube Music, Spotify and radio"
  WriteRegStr HKCU "Software\RegisteredApplications" "ToastiAudio" "Software\ToastiAudio\Capabilities"
  !insertmacro toastiTypes toastiAdd
!macroend

; Takes back only what customInstall wrote, and only on a real uninstall.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro toastiTypes toastiDrop
    DeleteRegValue HKCU "Software\RegisteredApplications" "ToastiAudio"
    DeleteRegKey HKCU "Software\Classes\ToastiAudio.Music"
    DeleteRegKey HKCU "Software\ToastiAudio\Capabilities"
    DeleteRegKey /ifempty HKCU "Software\ToastiAudio"
  ${endIf}
!macroend
