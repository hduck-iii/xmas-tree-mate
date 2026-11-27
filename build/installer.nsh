; 제거할 때 '윈도우를 켜면 자동 실행' 등록도 같이 지운다
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.haha.xmastreemate"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "com.haha.xmastreemate"
  ${endIf}
!macroend
