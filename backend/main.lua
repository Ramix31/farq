local M=require("millennium")
local log=require("logger")
local http=require("http")
local json=require("json")
-- Millennium 3.10.0 ends the plugin on errors raised by Lua itself, even inside pcall. error() is caught as usual,
-- so mistakes such as reading a field of nil are sent through it.
do
 local function bad()error("bad value",2)end
 local mt={__index=bad,__newindex=bad,__call=bad,__add=bad,__sub=bad,__mul=bad,__div=bad,__mod=bad,__pow=bad,__unm=bad,__concat=bad,__lt=bad,__le=bad,__len=bad}
 for _,v in ipairs{false,0,print,json.null} do debug.setmetatable(v,mt) end
 debug.setmetatable(nil,mt)
 -- The JSON module fails the same way, so web pages and cut files are refused before it sees them.
 -- shortcut: only the two ends are checked, replace with a full check if a broken middle is ever reported
 local lib=json
 json={encode=lib.encode,decode=function(t)
  assert(type(t)=="string" and t:sub(1,64):match("^%s*[%[{]") and t:sub(-64):match("[%]}]%s*$"),"not JSON")
  return lib.decode(t)
 end}
end
local cached,expiry,retry,good=nil,0,0,nil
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
 -- A time before the last attempt means the PC clock was set back, so the waits no longer count.
 if cached and now<expiry and now>=good.fetched then return cached end
 if now<retry and now>=retry-30 then return "{}" end
 local ok,result,n=pcall(fetch,false,now)
 if not ok or n<55 then
  local alt,other,k=pcall(fetch,true,now)
  if alt and (not ok or k>n) then ok,result=true,other end
 end
 if not ok then retry=now+30;log:info("Rates unavailable");return "{}" end
 local wait=3600
 if good and good.stamp<=now+3600 and good.stamp>now-259200 then
  for code in pairs(good.rates) do
   -- Fewer currencies than before: keep the full list while it is still valid, ask again in 5 minutes.
   if not result.rates[code] then result=good;result.fetched=now;result.partial=true;wait=300;break end
  end
 end
 good=result
 cached=json.encode(result)
 expiry=math.min(now+wait,result.stamp+259200)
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
  long BCryptHash(void *,void *,unsigned long,const char *,unsigned long,unsigned char *,unsigned long);
  long BCryptImportKeyPair(void *,void *,const unsigned short *,void **,const char *,unsigned long,unsigned long);
  long BCryptVerifySignature(void *,void *,const unsigned char *,unsigned long,const char *,unsigned long,unsigned long);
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
  -- Kept open until the process ends. The key needs its provider, and Lua may free them in any order.
  return ptr[0]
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
 local key=ptr[0]
 local function verify(message,sig)
  if type(sig)~="string" or #sig~=768 or sig:find("[^0-9a-f]") then return false end
  local alg=wide("SHA256")
  local pad=ffi.new("unsigned short *[1]",alg)
  return api.BCryptVerifySignature(key,pad,hash(message),32,bytes(sig),384,2)==0
 end
 return verify,function(s)return ffi.string(hash(s),32)end
end
-- Linux: the same key, signature and hash, checked by the system's OpenSSL.
local function openssl()
 local ffi=require("ffi")
 ffi.cdef[[
  void *d2i_PUBKEY(void **,const unsigned char **,long);
  void *EVP_MD_CTX_new(void);
  void EVP_MD_CTX_free(void *);
  const void *EVP_sha256(void);
  int EVP_DigestVerifyInit(void *,void **,const void *,void *,void *);
  int EVP_DigestVerify(void *,const unsigned char *,size_t,const unsigned char *,size_t);
  int EVP_Digest(const void *,size_t,unsigned char *,unsigned int *,const void *,void *);
 ]]
 local api
 for _,name in ipairs{"libcrypto.so.3","libcrypto.so.4","libcrypto.so.1.1","crypto"} do
  local ok,lib=pcall(ffi.load,name)
  if ok and pcall(function()return lib.EVP_DigestVerify end) then api=lib;break end
 end
 assert(api)
 local function bytes(h)return (h:gsub("..",function(x)return string.char(tonumber(x,16))end))end
 local der=bytes("308201a2300d06092a864886f70d01010105000382018f003082018a0282018100"..modulus.."0203010001")
 local key=api.d2i_PUBKEY(nil,ffi.new("const unsigned char *[1]",ffi.cast("const unsigned char *",der)),#der)
 assert(key~=nil)
 local function verify(message,sig)
  if type(sig)~="string" or #sig~=768 or sig:find("[^0-9a-f]") then return false end
  local ctx=api.EVP_MD_CTX_new()
  if ctx==nil then return false end
  local ok=api.EVP_DigestVerifyInit(ctx,nil,api.EVP_sha256(),nil,key)==1 and api.EVP_DigestVerify(ctx,bytes(sig),384,message,#message)==1
  api.EVP_MD_CTX_free(ctx)
  return ok
 end
 return verify,function(s)
  local out=ffi.new("unsigned char[32]")
  assert(api.EVP_Digest(s,#s,out,nil,api.EVP_sha256(),nil)==1)
  return ffi.string(out,32)
 end
end
local windows=require("ffi").os=="Windows"
local supported,verify,digest=pcall(windows and native or openssl)

local function authenticated(body)
 local envelope=json.decode(body)
 assert(type(envelope.payload)=="string" and #envelope.payload<1800000)
 assert(verify("SCC-UPDATE-v1\n"..envelope.payload,envelope.signature))
 return json.decode(envelope.payload)
end

local BUILD=46
local files={".millennium/Dist/index.js",".millennium/Dist/webkit.js","backend/main.lua","plugin.json"}
local root=M.steam_path().."/millennium/plugins/steam-currency-converter/"
-- On Linux, Millennium keeps plugins outside the Steam folder. This file knows where it was loaded from.
if not windows then
 local here=debug.getinfo(1,"S").source:match("^@(/.*/)backend/main%.lua$")
 root=here or (os.getenv("XDG_DATA_HOME") or (os.getenv("HOME") or "").."/.local/share").."/millennium/plugins/steam-currency-converter/"
end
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
 -- Renamed into place, so a crash never leaves half a journal.
 store(journal..".tmp",table.concat(stamps))
 assert(not fs.is_symlink(root..journal) and fs.rename(root..journal..".tmp",root..journal,true))
 assert(inside(journal))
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
local soon=false -- a feed did not answer, ask again after 5 minutes
local recovered,hadJournal=pcall(recover)
if not recovered then state="recovery" elseif hadJournal then state="restored" elseif not supported then state="unsupported" end
local function result()
 return json.encode({state=state,updateVersion=updateVersion,beta=updateBeta})
end
-- Beta packages carry a signed beta number, so neither feed can serve the other's package.
local function fetch(url,beta)
 local received,missing=false,false
 local ok,pkg=pcall(function()
  local r=http.get(url,{timeout=8})
  received=r~=nil and (r.status==200 or r.status_code==200)
  missing=r~=nil and (r.status==404 or r.status_code==404)
  assert(received and type(r.body)=="string")
  assert(#r.body<2400000)
  local x=authenticated(r.body)
  validate(x)
  if beta then assert(type(x.beta)=="number" and x.beta>=1 and x.beta<1000 and x.beta%1==0) else assert(x.beta==nil) end
  return x
 end)
 return ok and pkg or nil,received,missing
end
local function check(force)
 if not supported or state=="restored" or state=="recovery" or installed then return result() end
 local passed=os.time()-last -- negative after the PC clock was set back
 if passed>=0 and passed<(force and 30 or soon and 300 or 21600) then return result() end
 last=os.time()
 local pkg,received=fetch("https://raw.githubusercontent.com/Ramix31/steam-currency-converter/main/updates-v2.json",false)
 local lost,betaLost=not pkg,false
 soon=not received
 if betaOn() then
  local trial,answered,missing=fetch("https://raw.githubusercontent.com/Ramix31/farq/beta/updates-beta.json",true)
  betaLost=not answered and not missing -- 404 means no beta is published
  soon=soon or betaLost
  if pending and pending.beta then lost=not trial and not missing end
  if trial and trial.build>(pkg and pkg.build or BUILD) then pkg=trial end
 end
 -- An update that already passed the signature check stays when its own feed cannot be read.
 if pending and lost and pending.build>(pkg and pkg.build or BUILD) then pkg=pending end
 pending=nil;updateVersion=nil;updateBeta=nil
 if not pkg then state=received and "rejected" or "offline"
 elseif pkg.build>BUILD then pending=pkg;updateVersion=json.decode(pkg.files["plugin.json"]).version;updateBeta=pkg.beta;state="available"
 else state=betaLost and "offline" or "current" end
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
local library,familyMembers,activeAccount,seen={},{},'',0
local owned={}
-- Family without the signed-in user, and their wishlists (wants.lua). In memory only
local kin,kinKey,wanted={},'',{}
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
 local members={}
 for _,id in ipairs(type(data.members)=='table' and data.members or {}) do if type(id)=='number' then members[id]=true end end
 activeAccount,library,familyMembers,seen=data.account,items,members,os.time()
 owned=type(data.owned)=='table' and data.owned or {}
 local people,ids={},{}
 for _,m in ipairs(type(data.kin)=='table' and data.kin or {}) do
  local id,name
  if type(m)=='table' then id,name=m[1],m[2] end
  if #people<10 and type(id)=='number' and id>0 and id<4294967296 and id%1==0 and id~=tonumber(data.account) and not ids[id] then
   ids[id]=true;people[#people+1]={id=id,name=type(name)=='string' and #name<=320 and name or ''}
  end
 end
 table.sort(people,function(a,b) return a.id<b.id end)
 local key=data.account
 for _,p in ipairs(people) do key=key..string.format(':%.0f',p.id) end
 if key~=kinKey then kinKey,wanted=key,{} end
 kin=people
 -- Big reads leave far more garbage than data, and Lua would keep it for a long time
 data,items,members=nil,nil,nil;collectgarbage()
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

-- Games owned by other accounts on this PC, from Steam's local license caches. Read only, never sent or logged.
do
local bit = require("bit")
local floor, byte = math.floor, string.byte

local EXPIRED = 8 -- license flag: refunded, or an ended subscription/free weekend
local HOW = { [0] = "other", [1] = "key", [8] = "gift", [1024] = "free" }
local RANK = { bought = 0, gift = 1, key = 2, other = 3, free = 4 }

local function read(path)
  local h = io.open(path, "rb")
  if not h then return nil end
  local s = h:read("*a")
  h:close()
  return s
end

local function u32(s, i)
  local a, b, c, d = byte(s, i, i + 3)
  return a + b * 256 + c * 65536 + d * 16777216
end

-- The cache is XORed with Source's CUniformRandomStream, seeded with the account id
local function decrypt(s, seed)
  local idum, iv = math.max(seed, 1), {}
  local function step()
    local k = floor(idum / 127773)
    idum = 16807 * (idum - k * 127773) - 2836 * k
    if idum < 0 then idum = idum + 2147483647 end
  end
  for j = 39, 0, -1 do
    step()
    if j < 32 then iv[j] = idum end
  end
  local iy, out = iv[0], {}
  local limit = 0x7FFFFFFF - (0x80000000 % 95)
  for i = 1, #s do
    repeat
      step()
      local j = floor(iy / 67108864)
      iy, iv[j] = iv[j], idum
    until iy <= limit
    out[i] = string.char(bit.bxor(byte(s, i), 32 + iy % 95))
  end
  return table.concat(out)
end

local function protobuf(s, i, stop, on_field)
  local function varint()
    local r, m = 0, 1
    while true do
      local c = i <= stop and byte(s, i) or error("cut short")
      i = i + 1
      r = r + (c % 128) * m
      m = m * 128
      if c < 128 then return r end
    end
  end
  while i <= stop do
    local tag = varint()
    local field, wire = floor(tag / 8), tag % 8
    if wire == 0 then
      on_field(field, varint())
    elseif wire == 1 then
      i = i + 8
    elseif wire == 2 then
      local n = varint()
      if i + n - 1 > stop then return end
      on_field(field, i, i + n - 1)
      i = i + n
    elseif wire == 5 then
      if i + 3 > stop then return end
      on_field(field, u32(s, i))
      i = i + 4
    else
      return
    end
  end
end

local function each_license(s, fn)
  protobuf(s, 1, #s, function(field, first, last)
    if field ~= 2 or not last then return end
    local lic = {}
    protobuf(s, first, last, function(f, v) lic[f] = v end)
    fn(lic)
  end)
end

-- package id -> list of app ids
local function read_packages(path)
  local s = assert(read(path), "packageinfo.vdf not found")
  local out, i = {}, 9
  local function kv(apps, in_appids)
    while true do
      local t = byte(s, i)
      if t == 8 then i = i + 1 return end
      local e = s:find("\0", i + 1, true)
      local key = s:sub(i + 1, e - 1)
      i = e + 1
      if t == 0 then
        kv(apps, key == "appids")
      elseif t == 1 then
        i = s:find("\0", i, true) + 1
      elseif t == 2 or t == 3 or t == 4 or t == 6 then
        if in_appids then apps[#apps + 1] = u32(s, i) end
        i = i + 4
      elseif t == 7 or t == 10 then
        i = i + 8
      else
        error("unknown KV type " .. t)
      end
    end
  end
  while u32(s, i) ~= 0xFFFFFFFF do
    local id, apps = u32(s, i), {}
    i = i + 36
    kv(apps, false)
    out[id] = apps
  end
  return out
end

-- Read by line, because a profile name can hold quotes and braces
local function read_logins(path)
  local out, now = {}, nil
  for line in (read(path) or ""):gmatch("[^\r\n]+") do
    -- low 32 bits of the SteamID64, kept inside double precision
    local sid = line:match('^%s*"7656(%d+)"%s*$')
    if sid then
      now = {}
      out[tonumber(sid) - 1197960265728] = now
    elseif now then
      local k, v = line:match('^%s*"(%w+)"%s+"(.*)"%s*$')
      if k == "AccountName" then now.login = v elseif k == "PersonaName" then now.name = v:gsub("\\(.)", "%1") end
    end
  end
  return out
end

local function build(steam, dirs)
  local packages = read_packages(steam .. "/appcache/packageinfo.vdf")
  local logins = read_logins(steam .. "/config/loginusers.vdf")
  local owners, members, borrowed, partial = {}, {}, {}, false
  for _, id in ipairs(dirs) do
    local dir = steam .. "/userdata/" .. string.format("%.0f", id) .. "/config/"
    local lenders, lent, mine = {}, {}, {}
    local ok = pcall(function() each_license(decrypt(read(dir .. "licensecache"), id), function(lic)
      if lic[1] == 0 or bit.band(lic[7] or 0, EXPIRED) ~= 0 then return end
      -- licenses lent by Steam Families carry the lender's account id
      local owner, at, how = lic[12] or id, lic[2] or 0, HOW[lic[6] or 0] or "bought"
      if owner ~= id then lenders[owner] = true end
      for _, app in ipairs(packages[lic[1]] or {}) do
        local old = mine[app]
        if owner ~= id then
          lent[app] = true
        elseif not old or RANK[how] < RANK[old.how] or (how == old.how and at < old.time) then
          mine[app] = { how = how, time = at }
        end
      end
    end) end)
    -- An unreadable cache drops that account only
    if not ok then
      partial = true
    else
      members[id], borrowed[id] = lenders, lent
      for app, o in pairs(mine) do
        owners[app] = owners[app] or {}
        owners[app][id] = o
      end
    end
  end
  return { owners = owners, members = members, borrowed = borrowed, logins = logins, partial = partial }
end

local index, stamp
local failed, again = nil, 0 -- unreadable files are tried once a minute, not on every question
local offered, offeredTo = {}, "" -- accounts already shown to the signed-in one

-- Rebuilds the index when Steam has rewritten any of its caches
local function refresh(steam)
  local dirs, now = {}, { tostring(fs.last_write_time(steam .. "/appcache/packageinfo.vdf")),
    tostring(fs.last_write_time(steam .. "/config/loginusers.vdf")) }
  for _, e in ipairs(fs.list(steam .. "/userdata")) do
    local cache = steam .. "/userdata/" .. e.name .. "/config/licensecache"
    if tonumber(e.name) and fs.exists(cache) then
      dirs[#dirs + 1] = tonumber(e.name)
      now[#now + 1] = e.name .. ":" .. tostring(fs.last_write_time(cache))
    end
  end
  now = table.concat(now, "|")
  if now ~= stamp or (index.partial and os.time() >= again) then
    if now == failed and os.time() < again then error("unreadable") end
    index, stamp, failed, again = nil, nil, now, os.time() + 60
    index = build(steam, dirs)
    stamp, failed = now, nil
    collectgarbage()
  end
end

-- Accounts on this PC that own the app. Empty when the viewer or anyone in their Steam Family has it.
local function owners(app, viewer, family)
  local out, by = {}, index.owners[app] or {}
  if by[viewer] or index.borrowed[viewer][app] then return out end
  for id in pairs(by) do
    if family[id] or index.members[viewer][id] then return out end
  end
  for id, o in pairs(by) do
    -- Accounts removed from Steam's login list leave their files behind. Those stay hidden.
    local l = index.logins[id] or {}
    local name = l.name and l.name ~= "" and l.name or l.login or ""
    if name ~= "" then
      out[#out + 1] = { id = string.format("%.0f", id), name = name, free = o.how == "free", time = o.time or 0 }
    end
  end
  table.sort(out, function(a, b) return a.time < b.time end)
  for _, o in ipairs(out) do o.time = nil end
  return out
end

local B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

-- Steam's cached profile picture as base64, or "" when there is none
local function avatar(steam, id)
  local file = "/avatarcache/7656" .. string.format("%.0f", 1197960265728 + id) .. ".png"
  local s = read(steam .. "/config" .. file) or read(steam .. "/appcache" .. file)
  if not s then return "" end
  local out = {}
  for i = 1, #s, 3 do
    local a, b, c = byte(s, i, i + 2)
    local n = a * 65536 + (b or 0) * 256 + (c or 0)
    for k = 3, 0, -1 do
      local v = floor(n / 64 ^ k) % 64 + 1
      out[#out + 1] = ((k == 1 and not b) or (k == 0 and not c)) and "=" or B64:sub(v, v)
    end
  end
  return table.concat(out)
end

-- Quiet until Steam has told us who is signed in and who is in their family
function GetOwners(payload)
  local ok, result = pcall(function()
    local data = arg(payload)
    if data.account ~= activeAccount or seen == 0 or os.time() - seen > 90 then return end
    local viewer, found = tonumber(data.account), {}
    refresh(M.steam_path())
    if not viewer or viewer < 1 or not index.members[viewer] then return end
    if offeredTo ~= data.account then offered, offeredTo = {}, data.account end
    for i, id in ipairs(data.ids) do
      if i > 500 then break end
      if type(id) == "string" and id:match("^%d+$") and not library[id] then
        local list = owners(tonumber(id), viewer, familyMembers)
        if #list > 0 then found[id] = list end
        for _, o in ipairs(list) do offered[o.id] = true end
      end
    end
    return json.encode({ ready = true, found = found })
  end)
  return ok and result or '{"ready":false}'
end

function GetAvatar(payload)
  local ok, png = pcall(function()
    local id = arg(payload).id
    return offeredTo == activeAccount and os.time() - seen <= 90 and offered[id] and avatar(M.steam_path(), tonumber(id))
  end)
  return json.encode({ png = ok and png or "" })
end
end

-- Games in the Epic library, from the catalog file the Epic launcher keeps on this PC. Read only, never sent or logged.
do
local titles,stamp={},nil
local steam,steamList,familyList={},nil,nil
-- Suffixes that still mean "you have the base game". Remasters and remakes are different games and stay.
local EDITIONS={"digital deluxe edition","deluxe edition","standard edition","gold edition","ultimate edition","complete edition","premium edition","game of the year edition","goty edition","goty","20 year celebration"}

local function decode(s)
 local map={}
 for i=1,64 do map[("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"):byte(i)]=i-1 end
 local out,n={},0
 s=s:gsub("[^%w+/]","")
 for i=1,#s,4 do
  local a,b,c,d=s:byte(i,i+3)
  local v=map[a]*262144+(map[b] or 0)*4096+(c and map[c] or 0)*64+(d and map[d] or 0)
  local x=string.char(math.floor(v/65536),math.floor(v/256)%256,v%256)
  n=n+1;out[n]=d and x or x:sub(1,c and 2 or 1)
 end
 return table.concat(out)
end

local function words(s)
 s=s:gsub("\226\132\162",""):gsub("\194\174",""):gsub("\194\169",""):gsub("\226\128\153",""):gsub("'",""):gsub("&"," and ")
 -- Bytes above 127 are kept, so names in other scripts never collapse into each other
 return (s:lower():gsub("[%z\1-\47\58-\96\123-\127]+"," "):gsub("^ ",""):gsub(" $",""))
end

local function add(set,title,value)
 value=value or true
 if type(title)~="string" then return end
 local t=words(title)
 if #t>2 then set[t]=value end
 for _,e in ipairs(EDITIONS) do
  if #t>#e+3 and t:sub(-#e-1)==" "..e then set[t:sub(1,-#e-2)]=value;break end
 end
end

local function modified(path) return fs.exists(path) and tonumber(fs.last_write_time(path)) or 0 end

-- The 2026 launcher keeps one plain file per account. The one before it kept a base64 catalog for everyone.
local function source()
 local path=(os.getenv("ProgramData") or "C:/ProgramData").."/Epic/EpicGamesLauncher/Data/Catalog/catcache.bin"
 local time,new=modified(path),false
 local accounts=(os.getenv("LOCALAPPDATA") or "").."/com.epicgames.eglv2/cache/prod/account"
 for _,e in ipairs(fs.exists(accounts) and fs.list(accounts) or {}) do
  local file=accounts.."/"..e.name.."/library-cache.json"
  local t=modified(file)
  if t>0 and (t>time or not new) then path,time,new=file,t,true end
 end
 return path,time,new
end

local function refresh()
 local path,time,new=source()
 local now=time>0 and path..time or ""
 if now==stamp then return end
 local old=titles
 titles={}
 local ok,err=pcall(function()
  if now=="" then return end
  local h=assert(io.open(path,"rb"));local raw=h:read(33554433);h:close()
  assert(raw and #raw<=33554432)
  if new then
   for _,x in ipairs(json.decode(raw).items) do if x.owned==true then add(titles,x.title) end end
   return
  end
  for _,x in ipairs(json.decode(decode(raw))) do
   local kind={}
   for _,c in ipairs(type(x.categories)=="table" and x.categories or {}) do kind[c.path or ""]=true end
   local main=type(x.mainGameItem)=="table" and x.mainGameItem.id
   if kind.games and kind.applications and not kind.addons and not main then add(titles,x.title) end
  end
 end)
 collectgarbage()
 if not ok then titles=old;error(err) end
 stamp=now
end

-- Everything this account can already play on Steam, by id and by name: its own games and the family's
local function onSteam()
 if steamList==owned and familyList==library then return steam end
 local set={}
 for _,g in ipairs(owned) do
  if type(g[1])=="number" then set[string.format("#%.0f",g[1])]=true end
  add(set,g[2])
 end
 for id,g in pairs(library) do set["#"..id]=true;add(set,g.game) end
 steam,steamList,familyList=set,owned,library
 return set
end

local function answer(payload,has)
 local ok,result=pcall(function()
  local data,matches=arg(payload),{}
  -- Without a fresh Steam library nothing is certain, so nothing is marked
  if type(data.account)~="string" or data.account~=activeAccount or seen==0 or os.time()-seen>90 then return '{"ready":false,"wait":true}' end
  local found,have=has(data),onSteam()
  if not found then return '{"ready":false}' end
  for i,g in ipairs(data.games) do
   if i>500 then break end
   if type(g[1])=="string" and g[1]:match("^%d+$") and type(g[2])=="string" then
    local name=words(g[2])
    local hit=found["#"..g[1]] or found[name]
    if hit and (data.all==true or not have["#"..g[1]] and not have[name]) then matches[g[1]]=hit end
   end
  end
  return json.encode({ready=true,matches=matches})
 end)
 return ok and result or '{"ready":false}'
end

function EpicMatches(payload)
 return answer(payload,function() refresh();return stamp~="" and titles or nil end)
end

-- GOG Galaxy keeps its library in SQLite. Windows ships a SQLite of its own, so the file is opened read only with that.
local gog,gogStamp=nil,nil
local function rows(path,live,sql)
 local ffi=require("ffi")
 ffi.cdef[[int sqlite3_open_v2(const char*,void**,int,const char*);int sqlite3_close(void*);int sqlite3_busy_timeout(void*,int);
 int sqlite3_prepare_v2(void*,const char*,int,void**,const char**);int sqlite3_step(void*);const char*sqlite3_column_text(void*,int);int sqlite3_finalize(void*);]]
 local lib=ffi.load("winsqlite3")
 local db,st,out=ffi.new("void*[1]"),ffi.new("void*[1]"),{}
 -- With GOG closed there is no write-ahead log, and "immutable" keeps SQLite from creating one
 local uri="file:///"..path:gsub("\\","/"):gsub("[%%?# ]",function(c)return string.format("%%%02X",c:byte())end)..(live and "?mode=ro" or "?immutable=1")
 local ok=lib.sqlite3_open_v2(uri,db,65,nil)==0
 if ok then
  lib.sqlite3_busy_timeout(db[0],200)
  ok=lib.sqlite3_prepare_v2(db[0],sql,-1,st,nil)==0
  local rc=100
  while ok and rc==100 do
   rc=lib.sqlite3_step(st[0])
   if rc==100 then
    local r={}
    for i=0,2 do local v=lib.sqlite3_column_text(st[0],i);r[i+1]=v~=nil and ffi.string(v) or "" end
    out[#out+1]=r
   end
  end
  ok=ok and rc==101
  if st[0]~=nil then lib.sqlite3_finalize(st[0]) end
 end
 lib.sqlite3_close(db[0])
 assert(ok)
 return out
end

local function gogGames()
 local path=(os.getenv("ProgramData") or "C:/ProgramData").."/GOG.com/Galaxy/storage/galaxy-2.0.db"
 local time,log=modified(path),modified(path.."-wal")
 if time==0 then gog,gogStamp=nil,nil;return nil end
 local now=time..":"..log
 if now==gogStamp then return gog end
 local games,set={},{}
 -- Galaxy can also list games from other stores. Only real GOG releases count.
 for _,r in ipairs(rows(path,log>0,[[SELECT l.releaseKey,t.type,p.value FROM LibraryReleases l JOIN LicensedReleases x ON x.libraryId=l.id AND x.isOwned=1
  JOIN GamePieces p ON p.releaseKey=l.releaseKey JOIN GamePieceTypes t ON t.id=p.gamePieceTypeId
  WHERE substr(l.releaseKey,1,4)='gog_' AND t.type IN ('title','originalTitle','allGameReleases')]])) do
  local g=games[r[1]] or {names={}};games[r[1]]=g
  local fine,v=pcall(json.decode,r[3])
  if fine and type(v)=="table" then
   if r[2]~="allGameReleases" then g.names[#g.names+1]=v.title
   elseif type(v.releases)=="table" then
    for _,k in ipairs(v.releases) do
     local id=type(k)=="string" and k:match("^steam_(%d+)$")
     if id then set["#"..id]=true;g.steam=true end
    end
   end
  end
 end
 -- The name is only used when GOG does not know the Steam id
 for _,g in pairs(games) do if not g.steam then for _,n in ipairs(g.names) do add(set,n) end end end
 gog,gogStamp=set,now
 games=nil;collectgarbage()
 return set
end
function GogMatches(payload) return answer(payload,gogGames) end

-- Games given away right now. Both lists are public, and nothing about this PC or its games is sent.
local function get(url)
 local r=http.get(url,{timeout=5,verify_ssl=true,follow_redirects=false})
 assert(r and (r.status==200 or r.status_code==200) and type(r.body)=="string" and #r.body<=4194304)
 return json.decode(r.body)
end
-- "2026-12-28T16:00:59.000+02:00" or "...Z" to a timestamp
local function when(s)
 local y,m,d,h,n,c,zone=s:match("^(%d+)%-(%d+)%-(%d+)T(%d+):(%d+):(%d+)%.?%d*(.*)$")
 y,m,d=tonumber(y),tonumber(m),tonumber(d)
 if m<3 then y,m=y-1,m+12 end
 local days=365*y+math.floor(y/4)-math.floor(y/100)+math.floor(y/400)+math.floor((153*(m-3)+2)/5)+d-719469
 local sign,oh,om=zone:match("^([+-])(%d%d):?(%d%d)$")
 assert(sign or zone=="Z")
 return days*86400+h*3600+n*60+c-(sign and (oh*3600+om*60)*(sign=="-" and -1 or 1) or 0)
end
local function slug(s) return type(s)=="string" and s:match("^[%w_%-]+$") end

local function epicFree(cc)
 local set={}
 for _,x in ipairs(get("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country="..cc.."&allowCountries="..cc).data.Catalog.searchStore.elements) do
  pcall(function()
   local kind={}
   for _,c in ipairs(x.categories) do kind[c.path]=true end
   if kind.addons or x.offerType=="ADD_ON" or x.offerType=="DLC" or x.price.totalPrice.discountPrice~=0 then return end
   for _,group in ipairs(x.promotions.promotionalOffers) do for _,o in ipairs(group.promotionalOffers) do
    local stop=when(o.endDate)
    if o.discountSetting.discountPercentage==0 and when(o.startDate)<=os.time() and stop>os.time() then
     local page=slug(x.productSlug)
     for _,list in ipairs({x.offerMappings,type(x.catalogNs)=="table" and x.catalogNs.mappings}) do
      if not page and type(list)=="table" and list[1] then page=slug(list[1].pageSlug) end
     end
     add(set,x.title,{stop=stop,url="https://store.epicgames.com/"..(page and "p/"..page or "free-games")})
    end
   end end
  end)
 end
 return set
end

local function gogFree(cc)
 local home,query="https://sections.gog.com/v1/pages/2f","?countryCode="..cc.."&currencyCode=USD&locale=en-US"
 local set={}
 for _,s in ipairs(get(home..query).sections) do
  if s.sectionType=="GIVEAWAY_SECTION" and slug(s.sectionId) then
   local g=get(home.."/sections/"..s.sectionId..query).properties
   local p=type(g)=="table" and g.product
   if type(p)=="table" and type(g.endDate)=="string" then
    local stop,page=when(g.endDate),slug(p.slug)
    local value={stop=stop,url="https://www.gog.com/"..(page and "en/game/"..page or "en")}
    local known=false
    if stop>os.time() and tostring(p.id):match("^%d+$") then
     -- GOG knows the Steam number of most games. The name is only used when it does not.
     pcall(function()
      for _,r in ipairs(get("https://gamesdb.gog.com/platforms/gog/external_releases/"..p.id).game.releases) do
       if r.platform_id=="steam" and tostring(r.external_id):match("^%d+$") then set["#"..r.external_id]=value;known=true end
      end
     end)
     if not known then add(set,p.title,value) end
    end
   end
  end
 end
 return set
end

-- Asked again after an hour, or ten minutes after a failure
local function given(read)
 local set,country,next=nil,"",0
 return function(data)
  local cc=type(data.country)=="string" and data.country:match("^%u%u$") or "US"
  if cc~=country or os.time()>=next then
   local ok,new=pcall(read,cc)
   if ok then set=new elseif cc~=country then set=nil end
   country,next=cc,os.time()+(ok and 3600 or 600)
   collectgarbage()
  end
  if not set then return nil end
  for k,v in pairs(set) do if v.stop<=os.time() then set[k]=nil end end
  return set
 end
end
local epicGiven,gogGiven=given(epicFree),given(gogFree)
function EpicFree(payload) return answer(payload,epicGiven) end
function GogFree(payload) return answer(payload,gogGiven) end
end

-- Games the family has on public Steam wishlists. Asked only after the page calls FamilyWants, kept in memory only.
do
local mine,mineOf={},nil
local function isMine(id)
 if mineOf~=owned then
  mine,mineOf={},owned
  for _,g in ipairs(owned) do
   if type(g)=="table" and type(g[1])=="number" then mine[string.format("%.0f",g[1])]=true end
  end
 end
 return mine[id] or library[id]
end

local function wishlist(id)
 -- The whole number does not fit a double, so the first digits stay text
 local url="https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=7656"..string.format("%.0f",1197960265728+id)
 local r=http.get(url,{timeout=5,verify_ssl=true,follow_redirects=false})
 assert(type(r)=="table" and (r.status==200 or r.status_code==200) and type(r.body)=="string" and #r.body<=4194304,"no list")
 local body=r.body
 -- Read as text: a broken middle would end the backend inside the JSON module
 assert(body:sub(1,64):find('^%s*{%s*"response"%s*:%s*{') and body:sub(-64):find("}%s*}%s*$"),"no list")
 local set,n={},0
 for app in body:gmatch('"appid"%s*:%s*(%d+)%s*[,}]') do
  if #app<=10 and not set[app] then
   set[app]=true;n=n+1
   if n==5000 then break end
  end
 end
 return set
end

function FamilyWants(payload)
 local ok,result=pcall(function()
  local data=arg(payload)
  if type(data)~="table" or type(data.account)~="string" or data.account~=activeAccount or seen==0 or os.time()-seen>90 then return '{"ready":false}' end
  local lists,asked=wanted,false
  for _,p in ipairs(kin) do
   if not lists[p.id] or os.time()>=lists[p.id].next then
    -- http.get blocks the backend, so one person per call
    if asked then return '{"ready":false,"wait":true}' end
    asked=true
    local fine,set=pcall(wishlist,p.id)
    lists[p.id]={set=fine and set or {},failed=not fine,next=os.time()+(fine and 3600 or 600)}
    collectgarbage()
   end
  end
  local matches={}
  if data.all==true then
   -- The family window: every game they want, the most wanted first
   local found,order,open,failed={},{},0,0
   for _,p in ipairs(kin) do
    if next(lists[p.id].set) then open=open+1 end
    if lists[p.id].failed then failed=failed+1 end
    for id in pairs(lists[p.id].set) do
     if not isMine(id) then
      if not found[id] then found[id]={n=0,names={}};order[#order+1]=id end
      local f=found[id];f.n=f.n+1
      if p.name~="" then f.names[#f.names+1]=p.name end
     end
    end
   end
   table.sort(order,function(a,b)
    if found[a].n~=found[b].n then return found[a].n>found[b].n end
    return tonumber(a)>tonumber(b)
   end)
   -- shortcut: 900 games, prices are asked 150 at a time. Raise it if a family wants more
   for i=1,math.min(#order,900) do matches[order[i]]=found[order[i]] end
   return json.encode({ready=true,matches=matches,people=#kin,open=open,failed=failed})
  end
  for i,id in ipairs(type(data.ids)=="table" and data.ids or {}) do
   if i>500 then break end
   if type(id)=="string" and not isMine(id) then
    local n,names=0,{}
    for _,p in ipairs(kin) do
     if lists[p.id].set[id] then
      n=n+1
      if p.name~="" then names[#names+1]=p.name end
     end
    end
    if n>0 then matches[id]={n=n,names=names} end
   end
  end
  return json.encode({ready=true,matches=matches})
 end)
 return ok and result or '{"ready":false}'
end
end

-- Which family member has a copy of which game (lenders.js). In memory only, never written or sent anywhere.
do
local copies,toolsOff,parents=nil,nil,{}
local function text(id) return string.format("%.0f",id) end
local function whole(n) return type(n)=="number" and n>0 and n<4294967296 and n%1==0 end

function FamilyTools(payload)
 local data=arg(payload)
 if type(data.off)=="boolean" then
  toolsOff=data.off
  if toolsOff then copies,parents=nil,{};collectgarbage() end
 end
 return json.encode({off=toolsOff,have=copies~=nil and copies.account==data.account})
end

function CopiesSnapshot(payload)
 local data=arg(payload)
 assert(type(data.account)=="string" and type(data.people)=="table" and type(data.games)=="table")
 if toolsOff then return '{"ok":false}' end
 local people,games,base={},{},{}
 for i,id in ipairs(data.people) do assert(whole(id) and i<=10);people[i]=text(id) end
 assert(people[1]==data.account)
 for _,g in ipairs(data.games) do
  if type(g)=="table" and whole(g[1]) and type(g[2])=="table" then
   local owners,dlc={},{}
   for i,at in ipairs(g[2]) do
    local who=type(at)=="number" and people[at+1]
    if who then
     owners[#owners+1]=who
     local own=type(g[3])=="table" and g[3][i]
     if type(own)=="table" and #own>0 then
      dlc[who]={}
      for _,d in ipairs(own) do if whole(d) then dlc[who][#dlc[who]+1]=text(d);base[text(d)]=text(g[1]) end end
     end
    end
   end
   if #owners>0 then
    -- unsure 1: its other owners are not known, 2: its DLC is not known
    games[text(g[1])]={owners=owners,dlc=dlc,unsure=type(g[7])=="number" and g[7] or 0,use=type(g[4])=="number" and people[g[4]+1] or "",minutes=type(g[5])=="number" and g[5] or 0,
     name=type(g[6])=="string" and #g[6]<=320 and g[6] or ""}
   end
  end
 end
 copies={account=data.account,name=type(data.name)=="string" and #data.name<=320 and data.name or "",games=games}
 parents=base;data=nil;collectgarbage()
 return '{"ok":true}'
end

function FamilyCopies(payload)
 local ok,result=pcall(function()
  local data=arg(payload)
  if toolsOff then toolsOff=false end
  if type(data.account)~="string" or data.account~=activeAccount or seen==0 or os.time()-seen>90 then return '{"ready":false}' end
  -- Members as they are now: somebody who left is no owner any more
  local people,here={{id=activeAccount,name=copies and copies.account==activeAccount and copies.name or ""}},{[activeAccount]=true}
  for _,p in ipairs(kin) do local id=text(p.id);here[id]=true;people[#people+1]={id=id,name=p.name} end
  if #kin==0 then return json.encode({ready=true,me=activeAccount,people=people}) end
  if not copies or copies.account~=activeAccount then return '{"ready":false}' end
  local function owners(g)
   local list,set={},{}
   for _,id in ipairs(g.owners) do if here[id] then list[#list+1]=id;set[id]=true end end
   return list,set
  end
  if data.leave==nil then
   local found={}
   for i,id in ipairs(type(data.ids)=="table" and data.ids or {}) do
    if i>500 then break end
    local g=type(id)=="string" and copies.games[id]
    if g and g.unsure==0 then
     local list,set=owners(g)
     if #list>0 then
      local dlc={}
      for who,d in pairs(g.dlc) do if set[who] then dlc[who]=d end end
      found[id]={owners=list,dlc=dlc,use=set[g.use] and g.use or ""}
     end
    elseif not g and type(id)=="string" and parents[id] and copies.games[parents[id]] then
     -- A DLC asked for without its game: the members whose copy has it
     local list,from={},copies.games[parents[id]]
     for _,who in ipairs(from.owners) do
      if here[who] then for _,d in ipairs(from.dlc[who] or {}) do if d==id then list[#list+1]=who;break end end end
     end
     if #list>0 then found[id]={owners=list,dlc={},use=""} end
    end
   end
   return json.encode({ready=true,me=activeAccount,people=people,games=found})
  end
  -- What the user can no longer play when somebody leaves. When the user leaves: every game that is not theirs
  local lost,byId={},{}
  for _,p in ipairs(people) do p.gone,p.played=0,0;byId[p.id]=p end
  for id,g in pairs(copies.games) do
   local list,set=owners(g)
   if #list>0 and not set[activeAccount] then
    local function gone(p)
     p.gone=p.gone+1
     if g.minutes>0 then p.played=p.played+1 end
     if p.id==data.leave then lost[#lost+1]={id,g.name,g.minutes} end
    end
    gone(people[1])
    if #list==1 and g.unsure~=1 then gone(byId[list[1]]) end
   end
  end
  table.sort(lost,function(a,b)
   if a[3]~=b[3] then return a[3]>b[3] end
   return tonumber(a[1])>tonumber(b[1])
  end)
  -- shortcut: 900 games, the most played first. The counts are of all of them
  for i=#lost,901,-1 do lost[i]=nil end
  return json.encode({ready=true,me=activeAccount,people=people,lost=lost})
 end)
 return ok and result or '{"ready":false}'
end
end

-- The store page tells which currency is picked, a profile page on steamcommunity.com asks for it. In memory only.
do
local look,needCards,cartGap
local held,wanted={},0
-- What each account had at the last whole read, until Steam closes: shown at once while a new read is under way
local last={}
-- Short-lived public market quotes only. No inventory, user or selection in this cache.
local quotes={}
-- Last observed net prices for the cart only. Never used to fill the sale form.
local cartPrices,priceKeys,slot={},{},1
-- Bound the session cache to the maximum inventory scan (10 pages of 2,000).
local priceLimit=20000
local function keepCard(key,now,net)
 if not cartPrices[key] then
  local evict=priceKeys[slot]
  if evict then cartPrices[evict]=nil end
  priceKeys[slot]=key
  slot=slot%priceLimit+1
 end
 cartPrices[key]={at=now,net=net}
end
local function quoteBatch(data)
 local now=os.time()
 local currency=data.quoteCode
 if type(currency)~="string" or not currency:match("^%u%u%u$") then return "{}" end
 for k,v in pairs(quotes) do if now<v.at or now-v.at>=120 then quotes[k]=nil end end
 local out={}
 for i,k in ipairs(type(data.keys)=="table" and data.keys or {}) do
  if i>100 then break end
  if type(k)=="string" and #k<1500 then
   local q=quotes[currency..":"..k]
   if q then out[k]=q end
  end
 end
 for i,v in ipairs(type(data.quotes)=="table" and data.quotes or {}) do
  if i>100 then break end
  if type(v)=="table" and type(v.key)=="string" and #v.key<1500 and type(v.ask)=="number" and v.ask>0 and type(v.net)=="number" and v.net>0 and v.net<=v.ask then
   if v.card==true and v.key:match("^753/%d+%-") then keepCard(currency..":"..v.key,now,v.net) end
   quotes[currency..":"..v.key]={at=now,ask=v.ask,net=v.net,bid=tonumber(v.bid),depth=tonumber(v.depth)}
  end
 end
 return json.encode({quotes=out})
end
function ProfileLook(payload)
 local data=arg(payload)
 if data.quoteCode then return quoteBatch(data) end
 if data.gapUser then
  if type(data.gapUser)~="string" or not data.gapUser:match("^7656%d+$") or #data.gapUser~=17 then return "{}" end
  if type(data.short)=="number" then
   cartGap=data.short>0 and {user=data.gapUser,at=os.time(),amount=data.short,code=data.code,total=data.total==true or nil} or nil
   return "{}"
  end
  if cartGap and cartGap.user==data.gapUser and os.time()>=cartGap.at and os.time()-cartGap.at<600 then
   return json.encode({amount=cartGap.amount,code=cartGap.code,total=cartGap.total})
  end
  return "{}"
 end
 if type(data.look)=="table" then
  local l=data.look
  local function code(s,p) return type(s)=="string" and s:match(p) and s or "" end
  look={user=code(l.user,"^7656%d+$"),off=l.off==true,target=code(l.target,"^%u%u%u$"),cur=code(l.cur,"^%u%u%u$"),cc=code(l.cc,"^%l%l$"),digits=code(l.digits,"^%w%w?%w?%w?$"),conv=l.conv==true,tint=code(l.tint,"^#%x%x%x%x%x%x$"),size=code(l.size,"^%d%d$")}
 end
 local st=needCards and held[needCards]
 return json.encode({look=look,cards=not (st and st.left and os.time()>=st.at and os.time()<st.at+300) and needCards or nil,
  -- A cart waits for them right now, so the client may open a page for it
  now=needCards~=nil and os.time()>=wanted and os.time()<wanted+60 or nil})
end
-- What one trading card of a game costs in dollars, from Steam Card Exchange's public list of card sets. The whole list is asked for
-- and the games are looked up here, so the site learns nothing about the account. In memory, for an hour. The prices in it are up to 7 hours old.
-- After a failure it is asked for again in 5 s, then 10 s and so on: without it the cart shows nothing
local cards,at,wait,pause=nil,0,0,5
local function cardList(now)
 if cards and now>=at and now<at+3600 then return end
 if now<wait and now>=wait-600 then return end
 wait=now+pause;pause=math.min(600,pause*2)
 local r=http.get("https://www.steamcardexchange.net/api/request.php?GetBadgePrices_Guest",{timeout=10,verify_ssl=true,follow_redirects=false})
 assert(type(r)=="table" and (r.status==200 or r.status_code==200) and type(r.body)=="string" and #r.body<=8388608,"no list")
 local list,n={},0
 -- [["620","Portal 2"],8,"$0.96",time,1]. Cut at every [[" first, so a game without a price never gets the next one's
 local from=r.body:find('[["',1,true)
 while from do
  local to=r.body:find('[["',from+3,true)
  local app,size,sum=r.body:sub(from,(to or 0)-1):match('^%[%["(%d+)",".*"%],(%d+),"%$([%d.,]+)"')
  local s,p=tonumber(size),tonumber(((sum or ""):gsub(",","")))
  if s and p and s>0 and p>0 and p/s<1000 then list[app]=p/s;n=n+1 end
  from=to
 end
 assert(n>1000,"short list")
 cards,at,pause=list,now,5
end
-- The cards an account can sell. Steam gives a public inventory without sign-in. Any other one is read by the next page of
-- steamcommunity.com the user opens, which leaves it here. Kept by account, in memory only, and only for minutes: cards get sold.
-- Decode only a complete quoted market name, never the inventory document.
local function cardName(x,app)
 local start=x:find('"market_hash_name":"',1,true)
 if not start then return end
 start=start+#'"market_hash_name":'
 local i=start+1
 while i<=#x and i-start<2048 do
  local c=x:sub(i,i)
  if c=='"' then
   local ok,v=pcall(json.decode,'{"name":'..x:sub(start,i)..'}')
   if ok and type(v)=="table" and type(v.name)=="string" and v.name:sub(1,#app+1)==app.."-" then return v.name end
   return
  end
  i=i+(c=='\\' and 2 or 1)
 end
end
local function readPage(id,st)
 local r=http.get("https://steamcommunity.com/inventory/"..id.."/753/6?l=english&count=2000"..(st.from and "&start_assetid="..st.from or ""),{timeout=10,verify_ssl=true,follow_redirects=false})
 assert(type(r)=="table","no answer")
 local code=r.status or r.status_code
 if code==401 or code==403 then st.closed=true;return end
 local body=r.body
 assert(code==200 and type(body)=="string" and #body<=16777216 and body:sub(-200):find('"success":1',1,true) and body:sub(-1)=="}","no list")
 -- An answer without its items is a failure, not an empty inventory
 local total=body:sub(-300):match('"total_inventory_count":(%d+)')
 total=tonumber(total)
 -- A later page may be empty: the one before it ended exactly at the last item
 assert(total and (total==0 or st.from or body:find('"assets":[{',1,true)),"no items")
 -- Something came or went between two pages: start over, or cards are missed or counted twice
 if st.total and st.total~=total then
  st.again=(st.again or 0)+1;assert(st.again<3,"keeps changing")
  st.games,st.from,st.pages,st.total,st.short,st.rows={},nil,0,nil,nil,nil
  return
 end
 st.total=total
 -- Read as text: a broken middle would end the backend inside the JSON module
 local mark,kind,known='{"appid":753,"classid":"',{},{}
 local from=body:find(mark,1,true)
 while from do
  local to=body:find(mark,from+#mark,true)
  local x=body:sub(from,(to or 0)-1)
  local class,instance=x:match('^{"appid":753,"classid":"(%d+)","instanceid":"(%d+)"')
  local app=x:match('"market_fee_app":(%d+)')
  if class then known[class.."_"..instance]=true end
  if class and app and x:find('"marketable":1',1,true) and x:find('"internal_name":"item_class_2"',1,true) and not x:find('"internal_name":"cardborder_1"',1,true) then
   kind[class.."_"..instance]={app,x:match('"icon_url":"([%w_-]+)"') or "",cardName(x,app)}
  end
  from=to
 end
 for class,instance,amount in body:gmatch('"assetid":"%d+","classid":"(%d+)","instanceid":"(%d+)","amount":"(%d+)"') do
  local k=kind[class.."_"..instance]
  st.rows=(st.rows or 0)+1
  if not known[class.."_"..instance] then st.short=true end
  if k then
   local g=st.games[k[1]] or {n=0,icon=k[2]};st.games[k[1]]=g;g.n=g.n+tonumber(amount)
   if k[3] then g.names=g.names or {};g.names[k[3]]=(g.names[k[3]] or 0)+tonumber(amount) end
  end
 end
 local more,last=body:sub(-300):find('"more_items":1',1,true),body:sub(-300):match('"last_assetid":"(%d+)"')
 -- More is promised: without a new place to go on from, the rest is lost
 assert(not more or last and last~=st.from,"no next page")
 st.from=more and last or nil
 st.pages=st.pages+1
 st.done=not st.from or st.pages>=10
 if st.done and (st.from or (st.rows or 0)<total) then st.short=true end
end
local function answer(st,old,code)
 local exact=type(code)=="string" and not st.short
 local sum,now,age,byGame=0,os.time(),0,{}
 for _,g in pairs(st.games) do
  local n=0
  if exact then
   for name,qty in pairs(g.names or {}) do
    local q=cartPrices[code..":753/"..name]
    if not q or now<q.at or type(qty)~="number" or qty<1 then exact=false;break end
    age=math.max(age,now-q.at)
    byGame[g]=(byGame[g] or 0)+q.net*qty
    sum=sum+q.net*qty;n=n+qty
   end
   if n~=g.n then exact=false end
  end
 end
 if next(st.games) and not exact then pcall(cardList,now) end
 local out={}
 for app,g in pairs(st.games) do out[#out+1]={app=app,n=g.n,icon=g.icon,names=g.names,marketNet=exact and byGame[g] or nil,cost=cards and cards[app] or 0} end
 if #out==0 then return old and '{"games":[],"old":true}' or '{"games":[]}' end
 return json.encode({games=out,short=st.short,old=old,marketAge=exact and age or nil,marketNet=exact and sum or nil,marketCode=exact and code or nil})
end
function CardsHeld(payload)
 local data,now=arg(payload),os.time()
 local id=data.id
 if type(id)~="string" or not id:match("^7656%d+$") or #id~=17 then return "{}" end
 -- The last number, or no number to show
 local function rest() return last[id] and answer(last[id],true,data.code) or '{"closed":true}' end
 local st=held[id]
 if not st or now<st.at or now>=st.at+(st.left and 900 or st.wait and 600 or 300) then st={at=now,pages=0,games={}};held[id]=st end
 if not st.done and not st.closed then
  if st.wait and now<st.wait and now>=st.wait-600 then needCards,wanted=id,now;return rest() end
  if not pcall(readPage,id,st) then held[id]={at=now,pages=0,games={},wait=now+600};needCards,wanted=id,now;return rest() end
  if not st.done and not st.closed then return json.encode({wait=true}) end
 end
 if st.closed then needCards,wanted=id,now end
 if st.closed then return rest() end
 last[id]=st
 return answer(st,nil,data.code)
end
-- Something was put up for sale, crafted or turned into gems: what is kept here is old
function CardsStale(payload)
 local id=arg(payload).id
 if type(id)~="string" then return "{}" end
 last[id]=nil
 if held[id] and not held[id].wait then held[id]=nil end
 return json.encode({need=id==needCards})
end
function CardsLeave(payload)
 local data=arg(payload)
 if type(data.id)~="string" or data.id~=needCards or type(data.games)~="table" then return "{}" end
 local st={at=os.time(),pages=1,done=true,left=true,short=data.short==true or nil,games={}}
 for i,g in ipairs(data.games) do
  if i>20000 then break end
  if type(g)=="table" and type(g.app)=="number" and type(g.n)=="number" and g.n>0 and g.n<1e7 then
   st.games[string.format("%.0f",g.app)]={n=g.n,names=type(g.names)=="table" and g.names or nil,icon=type(g.icon)=="string" and #g.icon<1000 and g.icon:match("^[%w_-]+$") or ""}
  end
 end
 held[data.id],last[data.id]=st,st
 return '{"ok":true}'
end
end

return {ProfileLook=ProfileLook,CardsHeld=CardsHeld,CardsLeave=CardsLeave,CardsStale=CardsStale,FamilyTools=FamilyTools,CopiesSnapshot=CopiesSnapshot,FamilyCopies=FamilyCopies,FamilyWants=FamilyWants,EpicMatches=EpicMatches,GogMatches=GogMatches,EpicFree=EpicFree,GogFree=GogFree,GetOwners=GetOwners,GetAvatar=GetAvatar,FamilyMatches=FamilyMatches,FamilySnapshot=FamilySnapshot,AutoInstall=AutoInstall,BetaOn=BetaOn,BetaOff=BetaOff,GetUpdateMode=GetUpdateMode,AutomaticUpdates=AutomaticUpdates,ManualUpdates=ManualUpdates,NotifyUpdates=NotifyUpdates,PollUpdates=PollUpdates,CheckUpdates=CheckUpdates,InstallUpdate=InstallUpdate,RestartSteam=RestartSteam,on_load=function() log:info("Farq 1.7.0 ready, CNG="..tostring(supported)..", state="..state);M.ready() end,
on_unload=function()end,on_frontend_loaded=function()end,GetRates=GetRates}
