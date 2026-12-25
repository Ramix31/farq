local M=require("millennium")
local log=require("logger")
local http=require("http")
local json=require("json")
local cached,expiry,retry=nil,0,0
local function fetch(backup,now)
 local url=backup and "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json" or "https://open.er-api.com/v6/latest/USD"
 local reply=assert(http.get(url,{timeout=5,verify_ssl=true,follow_redirects=false}))
 assert((reply.status==200 or reply.status_code==200) and type(reply.body)=="string" and #reply.body<=131072)
 local x=json.decode(reply.body)
 local stamp=tonumber(x.time_last_update_unix)
 if backup then
  local y,m,d=x.date:match("^(%d%d%d%d)%-(%d%d)%-(%d%d)$")
  assert(y and x.usd and tonumber(x.usd.usd)==1)
  stamp=os.time({year=tonumber(y),month=tonumber(m),day=tonumber(d),hour=0,min=0,sec=0})
  local utc=os.date("!*t",stamp)
  utc.isdst=nil
  stamp=stamp+os.difftime(stamp,os.time(utc))
 else
  assert(x.result=="success" and x.base_code=="USD" and tonumber(x.rates.USD)==1)
 end
 assert(stamp and stamp<=now+3600 and stamp>now-259200)
 local rates,count={},0
 for code in string.gmatch("USD GBP EUR CHF RUB PLN BRL JPY NOK IDR MYR PHP SGD THB VND KRW TRY UAH MXN CAD AUD NZD CNY INR CLP PEN COP ZAR HKD TWD SAR AED SEK ARS BYN KZT KWD QAR CRC UYU CZK DKK HUF RON OMR BHD JOD IQD EGP MAD DZD TND LYD LBP YER","%u%u%u") do
  local value=tonumber(backup and x.usd[code:lower()] or (not backup and x.rates[code] or nil))
  if value and value>0 and value<1e9 then rates[code]=value;count=count+1 end
 end
 assert(count>=2)
 return {rates=rates,fetched=now,stamp=stamp,provider=backup and "cdn" or "primary"},count
end
function GetRates()
 local now=os.time()
 if cached and now<expiry then return cached end
 if now<retry then return "{}" end
 local ok,result,n=pcall(fetch,false,now)
 if not ok or n<55 then
  local alt,other,k=pcall(fetch,true,now)
  if alt and (not ok or k>n) then ok,result=true,other end
 end
 if not ok then retry=now+30;log:info("Rates unavailable");return "{}" end
 cached=json.encode(result)
 expiry=math.min(now+3600,result.stamp+259200)
 log:info("Rates refreshed via "..result.provider)
 return cached
end
-- Windows CNG. No software fallback: verification failure never authorizes a write.
local modulus="b4d0705dcc3685d492eee92656587bef2520002b5dd2a93cb56eb9d72942f2e4f5c7be9f6d0c46d784f0a735c2127bc3fdea954657742d2b4d3782f076fe68ae135d765f114cc6d29a4b322acd7384270f22212d6e58eb95f6e313dc9ab7b5a1c67d5468f604fb0c05566c5a11ef085744de9ec9128926700225aa2dacd319a402eaf73535f4bd2e0e9c3eed48dfe4cb4c005b38e96f8366bd44eb2da24a820ee66700b9b95a2882169d626f8e16544a6a93b109ecc3a21f0d31f498ed6a5bed4ba01247da5e1a06725cf20080438f6599512f4de15c1a8881485668cf87f16377db16c4980fc77c26410214a7ca5f623a99f859f97e0c98d704a01b7b7f20688b23ca270fbda3f7c00236a4e49d106d96cd08a17c3de99222dff4af96f7c745bf79c6e405c0cf91090c10a9f45fcfccb659efaaf543feea680e1e62e64de609b5d0069ac114a2bbf5e20956454a4d86624bb0cc684a242365a90acf74fd6753d930392bd63e15738919b3be24c8909bd8edac5a82de33f37b3909e37915833f"
local function native()
 local ffi=require("ffi")
 assert(ffi.os=="Windows")
 ffi.cdef[[
  long BCryptOpenAlgorithmProvider(void **,const unsigned short *,void *,unsigned long);
  long BCryptCloseAlgorithmProvider(void *,unsigned long);
  long BCryptHash(void *,void *,unsigned long,const char *,unsigned long,unsigned char *,unsigned long);
  long BCryptImportKeyPair(void *,void *,const unsigned short *,void **,const char *,unsigned long,unsigned long);
  long BCryptVerifySignature(void *,void *,const unsigned char *,unsigned long,const char *,unsigned long,unsigned long);
  long BCryptDestroyKey(void *);
 ]]
 local api=ffi.load("bcrypt")
 local function wide(s)
  local w=ffi.new("unsigned short[?]",#s+1)
  for i=1,#s do w[i-1]=s:byte(i) end
  return w
 end
 local function bytes(h)return (h:gsub("..",function(x)return string.char(tonumber(x,16))end))end
 local function provider(name)
  local ptr=ffi.new("void *[1]")
  assert(api.BCryptOpenAlgorithmProvider(ptr,wide(name),nil,0)==0)
  return ffi.gc(ptr[0],function(h)api.BCryptCloseAlgorithmProvider(h,0)end)
 end
 local sha,rsa=provider("SHA256"),provider("RSA")
 local function hash(s)
  local out=ffi.new("unsigned char[32]")
  assert(api.BCryptHash(sha,nil,0,s,#s,out,32)==0)
  return out
 end
 local blob=ffi.string(ffi.new("unsigned int[6]",{0x31415352,3072,3,384,0,0}),24).."\1\0\1"..bytes(modulus)
 local ptr=ffi.new("void *[1]")
 assert(api.BCryptImportKeyPair(rsa,nil,wide("RSAPUBLICBLOB"),ptr,blob,#blob,0)==0)
 local key=ffi.gc(ptr[0],function(h)api.BCryptDestroyKey(h)end)
 local function verify(message,sig)
  if type(sig)~="string" or #sig~=768 or sig:find("[^0-9a-f]") then return false end
  local alg=wide("SHA256")
  local pad=ffi.new("unsigned short *[1]",alg)
  return api.BCryptVerifySignature(key,pad,hash(message),32,bytes(sig),384,2)==0
 end
 return verify,function(s)return ffi.string(hash(s),32)end
end
local supported,verify,digest=pcall(native)

local function authenticated(body)
 local envelope=json.decode(body)
 assert(type(envelope.payload)=="string" and #envelope.payload<1800000)
 assert(verify("SCC-UPDATE-v1\n"..envelope.payload,envelope.signature))
 return json.decode(envelope.payload)
end

local BUILD=27
local files={".millennium/Dist/index.js",".millennium/Dist/webkit.js","backend/main.lua","plugin.json"}
local root=M.steam_path().."/millennium/plugins/steam-currency-converter/"
local fs=require("fs")
local function read(path)
 local h=assert(io.open(path,"rb"))
 local data=h:read("*a")
 h:close()
 return assert(data)
end
local function write(path,data)
 assert(not fs.is_symlink(path))
 local h=assert(io.open(path,"wb"))
 local ok=h:write(data)
 assert(h:close())
 assert(ok and read(path)==data)
end
local function checkSum(data)
 local a,b=1,0
 for i=1,#data do a=(a+data:byte(i))%65521;b=(b+a)%65521 end
 return b*65536+a
end
local function validate(pkg)
 assert(pkg.id=="steam-currency-converter" and type(pkg.build)=="number" and pkg.build>=1 and pkg.build%1==0 and pkg.build<100000000)
 for _,n in ipairs(files) do
  local d=pkg.files[n]
  assert(type(d)=="string" and #d>20 and #d<1500000 and checkSum(d)==pkg.checksums[n])
 end
 local info=json.decode(pkg.files["plugin.json"])
 assert(info.name==pkg.id and type(info.version)=="string" and info.version:match("^%d+%.%d+%.%d+$") and info.backendType=="lua" and info.build==pkg.build)
 assert(pkg.files["backend/main.lua"]:find("local BUILD="..string.format("%.0f",pkg.build).."\n",1,true))
end
-- is_symlink does not see Windows junctions, so compare the real location too.
local function inside(sub)
 if not fs.canonical then return false end
 local a,b=fs.canonical(root),fs.canonical(root..sub)
 if not a or not b or a=="" or b=="" then return false end
 local function norm(p)return (p:gsub("\\","/"):gsub("/+$",""):lower())end
 return norm(b)==norm(a).."/"..sub:lower()
end
local journal="update.scc-journal"
local function exists(n)
 local h=io.open(root..n,"rb")
 if h then h:close();return true end
 return false
end
local function store(n,data)
 assert(not fs.is_symlink(root..n) and (not exists(n) or inside(n)))
 write(root..n,data)
 assert(inside(n))
end
local function finish()
 assert(inside(journal))
 fs.remove(root..journal)
 assert(not exists(journal))
end
local function recover()
 if not exists(journal) then return false end
 assert(supported and inside(journal))
 local stamp=read(root..journal)
 assert(#stamp==32*#files)
 local saved={}
 for i,n in ipairs(files) do
  assert(inside(n) and inside(n..".scc-bak"))
  local old=read(root..n..".scc-bak")
  assert(digest(old)==stamp:sub(32*i-31,32*i))
  saved[n]=old
 end
 for _,n in ipairs(files) do
  if read(root..n)~=saved[n] then
   store(n..".scc-new",saved[n])
   assert(inside(n) and fs.rename(root..n..".scc-new",root..n,true))
   assert(read(root..n)==saved[n])
  end
 end
 finish()
 return true
end
local policyFile="update-mode.txt"
local function readMode()
 if inside(policyFile) then
  local s=read(root..policyFile)
  if s=="manual" or s=="auto" then return s end
 end
 return "notify"
end
local function mode()
 local ok,m=pcall(readMode)
 return ok and m or "manual"
end
local betaFile="beta.txt"
local function betaOn()
 local ok,on=pcall(function()return inside(betaFile) and read(root..betaFile)=="on" end)
 return ok and on
end
local function modes()return json.encode({mode=mode(),beta=betaOn()})end
local function setMode(value)
 store(policyFile..".tmp",value)
 assert(not fs.is_symlink(root..policyFile))
 assert(fs.rename(root..policyFile..".tmp",root..policyFile,true))
 assert(inside(policyFile) and readMode()==value)
 return modes()
end
function GetUpdateMode()return modes()end
function NotifyUpdates()return setMode("notify")end
function ManualUpdates()return setMode("manual")end
function AutomaticUpdates()return setMode("auto")end


local function install(pkg)
 assert(supported and not exists(journal))
 validate(pkg)
 if fs.is_symlink(root..".millennium") or fs.is_symlink(root..".millennium/Dist") or fs.is_symlink(root.."backend") then return "blocked" end
 local original={}
 for _,n in ipairs(files) do
  if not inside(n) then return "blocked" end
  original[n]=read(root..n)
 end
 for _,n in ipairs(files) do
  local p=root..n
  assert(inside(n) and not fs.is_symlink(p))
  store(n..".scc-bak",original[n])
  store(n..".scc-new",pkg.files[n])
 end
 local stamps={}
 for _,n in ipairs(files) do stamps[#stamps+1]=digest(original[n]) end
 store(journal,table.concat(stamps))
 local ok=pcall(function()
  for _,n in ipairs(files) do
   local p=root..n
   assert(inside(n) and inside(n..".scc-new"))
   assert(read(p..".scc-new")==pkg.files[n])
   assert(fs.rename(p..".scc-new",p,true))
   assert(read(p)==pkg.files[n])
  end
 end)
 if ok then finish();return "installed" end
 -- Restore only changed files, atomically. Keep the disk backups intact.
 for _,n in ipairs(files) do
  pcall(function()
   local p=root..n
   assert(inside(n))
   if read(p)~=original[n] then
    write(p..".scc-new",original[n])
    assert(inside(n..".scc-new") and inside(n))
    assert(fs.rename(p..".scc-new",p,true))
   end
  end)
 end
 local complete=true
 for _,n in ipairs(files) do
  if not pcall(function()assert(inside(n) and read(root..n)==original[n])end) then
   complete=false
   log:info("Restore not verified: "..n)
  end
 end
 if not complete then return "recovery" end
 finish()
 return "failed"
end
local updateVersion,updateBeta
local pending,installed,last,state=nil,nil,0,"idle"
local recovered,hadJournal=pcall(recover)
if not recovered then state="recovery" elseif hadJournal then state="restored" elseif not supported then state="unsupported" end
local function result()
 return json.encode({state=state,updateVersion=updateVersion,beta=updateBeta})
end
-- Beta packages carry a signed beta number, so neither feed can serve the other's package.
local function fetch(url,beta)
 local received=false
 local ok,pkg=pcall(function()
  local r=http.get(url,{timeout=8})
  received=r.status==200 or r.status_code==200
  assert(received and type(r.body)=="string")
  assert(#r.body<2400000)
  local x=authenticated(r.body)
  validate(x)
  if beta then assert(type(x.beta)=="number" and x.beta>=1 and x.beta<1000 and x.beta%1==0) else assert(x.beta==nil) end
  return x
 end)
 return ok and pkg or nil,received
end
local function check(force)
 if not supported or state=="restored" or state=="recovery" or installed or os.time()-last<(force and 30 or state=="offline" and 300 or 21600) then return result() end
 last=os.time()
 local pkg,received=fetch("https://raw.githubusercontent.com/Ramix31/steam-currency-converter/main/updates-v2.json",false)
 if betaOn() then
  local trial=fetch("https://raw.githubusercontent.com/Ramix31/farq/beta/updates-beta.json",true)
  if trial and trial.build>(pkg and pkg.build or BUILD) then pkg=trial end
 end
 pending=nil;updateVersion=nil;updateBeta=nil
 if not pkg then state=received and "rejected" or "offline"
 elseif pkg.build>BUILD then pending=pkg;updateVersion=json.decode(pkg.files["plugin.json"]).version;updateBeta=pkg.beta;state="available"
 else state="current" end
 return result()
end
local function applyUpdate()
 if pending and not installed then
  local ok,outcome=pcall(install,pending)
  state=ok and outcome or (exists(journal) and "recovery" or "failed")
  if state=="installed" then installed=pending.build end
  if state~="failed" then pending=nil end
 end
 return result()
end

local function setBeta(value)
 store(betaFile,value)
 assert(betaOn()==(value=="on"))
 last=0
 if state=="available" or state=="failed" then pending=nil;updateVersion=nil;updateBeta=nil;state="idle" end
 return modes()
end
function BetaOn()return setBeta("on")end
function BetaOff()return setBeta("off")end
function AutoInstall()
 if mode()=="auto" then return applyUpdate() end
 return result()
end
function PollUpdates()if mode()=="manual" then return result() end;return check(false)end
function CheckUpdates()return check(true)end
function InstallUpdate()return applyUpdate()end
function RestartSteam()
 if state~="installed" then return json.encode({restart="failed"}) end
 local ok,answer=pcall(function()return M.call_frontend_method("RestartSteam")end)
 return json.encode({restart=ok and (answer=="ok" or answer=="busy") and answer or "failed"})
end
-- Only keep the active library in memory. Return matches for the requested store tiles.
local library,activeAccount,seen={},'',0
local function arg(v)
 if type(v)=='table' then v=v.payload or v[1] end
 assert(type(v)=='string' and #v<=2097152)
 return json.decode(v)
end
function FamilySnapshot(payload)
 local data=arg(payload)
 assert(type(data.account)=='string' and data.account:match('^%d+$') and #data.account<=10)
 local items={}
 for _,g in ipairs(data.games) do
  local id,owner,copies=g[1],data.names[g[2]],g[3]
  if type(id)=='number' and id>0 and id%1==0 and type(copies)=='number' then
   items[string.format('%.0f',id)]={name=type(owner)=='string' and #owner<=320 and owner or '',copies=copies,game=type(g[4])=="string" and #g[4]<=384 and g[4] or ""}
  end
 end
 activeAccount,library,seen=data.account,items,os.time()
 return 'ok'
end
function FamilyMatches(payload)
 local data=arg(payload)
 if data.account~=activeAccount or os.time()-seen>90 or seen==0 then return '{"ready":false}' end
 local matches={}
 for i,id in ipairs(data.ids) do
  if i>500 then break end
  if type(id)=='string' and library[id] then matches[id]=library[id] end
 end
 return json.encode({ready=true,matches=matches})
end


return {FamilyMatches=FamilyMatches,FamilySnapshot=FamilySnapshot,AutoInstall=AutoInstall,BetaOn=BetaOn,BetaOff=BetaOff,GetUpdateMode=GetUpdateMode,AutomaticUpdates=AutomaticUpdates,ManualUpdates=ManualUpdates,NotifyUpdates=NotifyUpdates,PollUpdates=PollUpdates,CheckUpdates=CheckUpdates,InstallUpdate=InstallUpdate,RestartSteam=RestartSteam,on_load=function() log:info("Farq 1.3.2 ready, CNG="..tostring(supported)..", state="..state);M.ready() end,
on_unload=function()end,on_frontend_loaded=function()end,GetRates=GetRates}
