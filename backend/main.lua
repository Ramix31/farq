local M=require("millennium")
local log=require("logger")
local http=require("http")
local json=require("json")
local cached,expiry,retry=nil,0,0
local function fetch(backup,now)
 local url=backup and "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json" or "https://open.er-api.com/v6/latest/USD"
 local x=json.decode(http.get(url,{timeout=5}).body)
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
 for code in string.gmatch("USD GBP EUR CHF RUB PLN BRL JPY NOK IDR MYR PHP SGD THB VND KRW TRY UAH MXN CAD AUD NZD CNY INR CLP PEN COP ZAR HKD TWD SAR AED SEK ARS ILS BYN KZT KWD QAR CRC UYU BGN HRK CZK DKK HUF RON","%u%u%u") do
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
 if not ok or n<47 then
  local alt,other,k=pcall(fetch,true,now)
  if alt and (not ok or k>n) then ok,result=true,other end
 end
 if not ok then retry=now+30;log:info("Rates unavailable");return "{}" end
 cached=json.encode(result)
 expiry=math.min(now+3600,result.stamp+259200)
 log:info("Rates refreshed via "..result.provider)
 return cached
end
return {on_load=function() log:info("Steam Currency Converter 1.0.0 ready");M.ready() end,
on_unload=function()end,on_frontend_loaded=function()end,GetRates=GetRates}
