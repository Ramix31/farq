; Build: ISCC /DPluginVer=1.1.1 setup.iss
#define Plugin "steam-currency-converter"
[Setup]
AppId=SteamCurrencyConverterMillennium
AppName=Steam Currency Converter
AppVersion={#PluginVer}
AppVerName=Steam Currency Converter {#PluginVer}
AppPublisher=Ramix31
AppPublisherURL=https://github.com/Ramix31/steam-currency-converter
VersionInfoVersion={#PluginVer}
PrivilegesRequired=lowest
DefaultDirName={code:SteamDir}\millennium\plugins\{#Plugin}
UsePreviousAppDir=no
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=yes
DirExistsWarning=no
CloseApplications=no
UninstallFilesDir={localappdata}\Steam Currency Converter
UninstallDisplayIcon={localappdata}\Steam Currency Converter\icon.ico
SetupIconFile=icon.ico
WizardStyle=modern
WizardSmallImageFile=logo.png
WizardImageFile=banner.png
OutputDir=..\out
OutputBaseFilename=Steam-Currency-Converter-Setup-{#PluginVer}
Compression=lzma2
SolidCompression=yes

[Languages]
Name: en; MessagesFile: compiler:Default.isl
Name: ar; MessagesFile: compiler:Languages\Arabic.isl
Name: es; MessagesFile: compiler:Languages\Spanish.isl

[CustomMessages]
en.Hello=This adds local prices, region comparison and a wishlist budget to the Steam Store.%n%nYour Steam account and games are not touched. Steam will restart once.
ar.Hello=تضيف الأسعار بعملتك ومقارنة المناطق وميزانية قائمة الأمنيات إلى متجر ستيم.%n%nما تلمس حسابك ولا ألعابك. ستيم بيعيد التشغيل مرة وحدة.
es.Hello=Añade precios en tu moneda, comparación de regiones y presupuesto de la lista de deseados a la tienda de Steam.%n%nNo toca tu cuenta ni tus juegos. Steam se reiniciará una vez.
en.NoSteam=Steam was not found on this PC.
ar.NoSteam=ما لقينا ستيم على هذا الجهاز.
es.NoSteam=No se encontró Steam en este equipo.
en.NoMillennium=This plugin needs Millennium, which is not installed yet.%n%nInstall it, open Steam once, then run this setup again.%n%nOpen the Millennium website now?
ar.NoMillennium=الإضافة تحتاج برنامج Millennium، وهو غير مثبّت عندك.%n%nثبّته وافتح ستيم مرة، ثم شغّل هذا الملف من جديد.%n%nتبي تفتح موقع Millennium الآن؟
es.NoMillennium=Este complemento necesita Millennium, que aún no está instalado.%n%nInstálalo, abre Steam una vez y vuelve a ejecutar este instalador.%n%n¿Abrir ahora la web de Millennium?
en.Newer=A newer version of the plugin is already installed. Nothing was changed.
ar.Newer=عندك نسخة أحدث من الإضافة. ما تغيّر شيء.
es.Newer=Ya tienes una versión más reciente. No se ha cambiado nada.
en.CloseSteam=Steam has to close for a moment to finish the installation.%n%nClose it now?
ar.CloseSteam=لازم ينقفل ستيم لحظات عشان يكتمل التثبيت.%n%nنقفله الآن؟
es.CloseSteam=Steam debe cerrarse un momento para terminar la instalación.%n%n¿Cerrarlo ahora?
en.Cancelled=Steam is still open, so nothing was installed.
ar.Cancelled=ستيم لا يزال مفتوحًا، وما تم تثبيت شيء.
es.Cancelled=Steam sigue abierto, así que no se ha instalado nada.
en.Game=A game is running. Close it and try again.
ar.Game=فيه لعبة شغّالة. اقفلها وحاول مرة ثانية.
es.Game=Hay un juego en ejecución. Ciérralo e inténtalo de nuevo.
en.Closing=Closing Steam...
ar.Closing=جاري إغلاق ستيم...
es.Closing=Cerrando Steam...
en.OpenSteam=Open Steam
ar.OpenSteam=فتح ستيم
es.OpenSteam=Abrir Steam
en.Done=Open the Steam Store, choose your currency and press Save and start.
ar.Done=افتح متجر ستيم، اختر عملتك واضغط حفظ وبدء.
es.Done=Abre la tienda de Steam, elige tu moneda y guarda.
en.EnableSelf=Last step: in Steam, open Millennium's plugin settings and turn on Steam Currency Converter.
ar.EnableSelf=آخر خطوة: افتح إعدادات الإضافات في Millennium داخل ستيم وفعّل Steam Currency Converter.
es.EnableSelf=Último paso: en Steam, abre los ajustes de complementos de Millennium y activa Steam Currency Converter.

[Files]
Source: ..\plugin.json; DestDir: {app}; Flags: ignoreversion
Source: ..\backend\main.lua; DestDir: {app}\backend; Flags: ignoreversion
Source: ..\.millennium\Dist\webkit.js; DestDir: {app}\.millennium\Dist; Flags: ignoreversion
Source: ..\.millennium\Dist\index.js; DestDir: {app}\.millennium\Dist; Flags: ignoreversion
Source: icon.ico; DestDir: {localappdata}\Steam Currency Converter; Flags: ignoreversion

[Run]
Filename: {code:SteamDir}\steam.exe; Description: {cm:OpenSteam}; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: files; Name: {app}\*.scc-new
Type: files; Name: {app}\*.scc-bak
Type: files; Name: {app}\backend\*.scc-new
Type: files; Name: {app}\backend\*.scc-bak
Type: files; Name: {app}\.millennium\Dist\*.scc-new
Type: files; Name: {app}\.millennium\Dist\*.scc-bak

[Code]
var Enabled: Boolean;

function SteamDir(Param: String): String;
begin
  Result := ExpandConstant('{param:SteamPath}');
  if Result = '' then RegQueryStringValue(HKCU, 'Software\Valve\Steam', 'SteamPath', Result);
  StringChangeEx(Result, '/', '\', True);
  Result := RemoveBackslashUnlessRoot(Result);
end;

function BuildOf(const Text: AnsiString): Integer;
var S, N: String; P: Integer;
begin
  Result := 0; S := String(Text); P := Pos('"build"', S);
  if P = 0 then Exit;
  P := P + 7; N := '';
  while (P <= Length(S)) and ((S[P] = ' ') or (S[P] = ':')) do P := P + 1;
  while (P <= Length(S)) and (S[P] >= '0') and (S[P] <= '9') do begin N := N + S[P]; P := P + 1; end;
  Result := StrToIntDef(N, 0);
end;

function InitializeSetup: Boolean;
var Dir: String; Old, New: AnsiString; Code: Integer;
begin
  Result := False;
  Dir := SteamDir('');
  if (Dir = '') or not FileExists(Dir + '\steam.exe') then begin
    SuppressibleMsgBox(CustomMessage('NoSteam'), mbError, MB_OK, IDOK); Exit;
  end;
  if not DirExists(Dir + '\millennium') then begin
    if SuppressibleMsgBox(CustomMessage('NoMillennium'), mbInformation, MB_YESNO, IDNO) = IDYES then
      ShellExec('open', 'https://steambrew.app', '', '', SW_SHOW, ewNoWait, Code);
    Exit;
  end;
  if LoadStringFromFile(Dir + '\millennium\plugins\{#Plugin}\plugin.json', Old) then begin
    ExtractTemporaryFile('plugin.json');
    LoadStringFromFile(ExpandConstant('{tmp}\plugin.json'), New);
    if BuildOf(Old) > BuildOf(New) then begin
      SuppressibleMsgBox(CustomMessage('Newer'), mbInformation, MB_OK, IDOK); Exit;
    end;
  end;
  Result := True;
end;

function SteamRunning: Boolean;
var Locator, Service, List: Variant; I: Integer;
begin
  Result := False;
  Locator := CreateOleObject('WbemScripting.SWbemLocator');
  Service := Locator.ConnectServer('.', 'root\CIMV2');
  List := Service.ExecQuery('SELECT ExecutablePath FROM Win32_Process WHERE Name="steam.exe"');
  for I := 0 to List.Count - 1 do
    { The path is hidden when Steam runs as administrator. Treat that as our Steam. }
    if VarIsNull(List.ItemIndex(I).ExecutablePath) then Result := True
    else if CompareText(List.ItemIndex(I).ExecutablePath, SteamDir('') + '\steam.exe') = 0 then Result := True;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var I, Code: Integer; Game: Cardinal;
begin
  Result := '';
  try
    if not SteamRunning then Exit;
    if RegQueryDWordValue(HKCU, 'Software\Valve\Steam', 'RunningAppID', Game) and (Game <> 0) then begin
      Result := CustomMessage('Game'); Exit;
    end;
    if SuppressibleMsgBox(CustomMessage('CloseSteam'), mbConfirmation, MB_YESNO, IDYES) <> IDYES then begin
      Result := CustomMessage('Cancelled'); Exit;
    end;
    WizardForm.PreparingLabel.Visible := True;
    WizardForm.PreparingLabel.Caption := CustomMessage('Closing');
    WizardForm.Refresh;
    Exec(SteamDir('') + '\steam.exe', '-shutdown', '', SW_SHOW, ewNoWait, Code);
    for I := 1 to 60 do begin
      Sleep(1000);
      if not SteamRunning then Exit;
    end;
    Result := CustomMessage('Cancelled');
  except
    Log('Steam check failed: ' + GetExceptionMessage);
  end;
end;

function Blank(C: AnsiChar): Boolean;
begin
  Result := (C = ' ') or (C = #9) or (C = #13) or (C = #10);
end;

{ Adds the plugin to Millennium's list as text, so every other setting stays byte for byte the same. }
function EnablePlugin: Boolean;
var Name: String; S, Rest, Items: AnsiString; P, Q: Integer;
begin
  Result := False;
  Name := SteamDir('') + '\millennium\config\config.json';
  if not LoadStringFromFile(Name, S) then Exit;
  P := Pos('"enabledPlugins"', S);
  if P = 0 then Exit;
  P := P + Length('"enabledPlugins"');
  Rest := Copy(S, P, Length(S));
  if Pos('"enabledPlugins"', Rest) > 0 then Exit;
  while (P <= Length(S)) and Blank(S[P]) do P := P + 1;
  if (P > Length(S)) or (S[P] <> ':') then Exit;
  P := P + 1;
  while (P <= Length(S)) and Blank(S[P]) do P := P + 1;
  if (P > Length(S)) or (S[P] <> '[') then Exit;
  Rest := Copy(S, P + 1, Length(S));
  Q := Pos(']', Rest);
  if Q = 0 then Exit;
  Items := Copy(Rest, 1, Q - 1);
  if (Pos('[', Items) > 0) or (Pos('{', Items) > 0) then Exit;
  Q := Length(S);
  while Blank(S[Q]) do Q := Q - 1;
  if S[Q] <> '}' then Exit;
  if Pos('"{#Plugin}"', Items) > 0 then begin Result := True; Exit; end;
  if Pos('"', Items) > 0 then Rest := ', ' + Rest;
  if not CopyFile(Name, Name + '.scc-backup', False) then Exit;
  Result := SaveStringToFile(Name, Copy(S, 1, P) + '"{#Plugin}"' + Rest, False);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then Enabled := EnablePlugin;
end;

procedure InitializeWizard;
begin
  WizardForm.WelcomeLabel2.Caption := CustomMessage('Hello');
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpFinished then
    if Enabled then WizardForm.FinishedLabel.Caption := CustomMessage('Done')
    else WizardForm.FinishedLabel.Caption := CustomMessage('EnableSelf') + #13#10#13#10 + CustomMessage('Done');
end;
