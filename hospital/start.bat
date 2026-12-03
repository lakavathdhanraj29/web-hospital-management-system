@echo off
cd /d "%~dp0"
if not exist out mkdir out
javac -encoding UTF-8 -d out src\com\hospital\model\*.java src\com\hospital\util\*.java src\com\hospital\store\*.java src\com\hospital\HospitalServer.java
if errorlevel 1 (
  echo Compilation failed!
  pause
  exit /b 1
)
echo Starting Hospital Management System on http://localhost:8080 ...
java -cp out com.hospital.HospitalServer 8080
