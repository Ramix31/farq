using System;
using System.IO;
using System.Xml;
using System.Text;
using System.Linq;
using System.Security.Principal;
using System.Security.AccessControl;
using System.Runtime.Serialization.Json;
class Guard {
 const string Plugin="steam-currency-converter";
 static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
 static void Check(string path) {
  if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("Reparse point");
 }
 static void Lock(string path){
  Check(path);
  var info=new DirectoryInfo(path);
  var acl=new DirectorySecurity();
  acl.SetAccessRuleProtection(true,false);
  foreach(var id in new[]{WindowsIdentity.GetCurrent().User,new SecurityIdentifier("S-1-5-18"),new SecurityIdentifier("S-1-5-32-544")})
   acl.AddAccessRule(new FileSystemAccessRule(id,FileSystemRights.FullControl,InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit,PropagationFlags.None,AccessControlType.Allow));
  info.SetAccessControl(acl);
 }
 static void VerifyTree(string path){
  Check(path);
  foreach(var f in Directory.GetFileSystemEntries(path)){
   Check(f);
   if(Directory.Exists(f))VerifyTree(f);
  }
 }
 static XmlDocument Parse(byte[] data){
  var quotas=new XmlDictionaryReaderQuotas{MaxDepth=64,MaxStringContentLength=2097152,MaxArrayLength=200000,MaxNameTableCharCount=100000};
  var doc=new XmlDocument{XmlResolver=null,PreserveWhitespace=true};
  using(var reader=JsonReaderWriterFactory.CreateJsonReader(data,quotas))doc.Load(reader);
  if(doc.DocumentElement.GetAttribute("type")!="object")throw new InvalidDataException();
  foreach(XmlElement obj in doc.SelectNodes("//*[@type='object']"))
   if(obj.ChildNodes.OfType<XmlElement>().GroupBy(n=>n.Name=="a:item"?n.GetAttribute("item"):n.Name).Any(g=>g.Count()>1))throw new InvalidDataException();
  return doc;
 }
 static void Enable(string home){
  var folder=Path.Combine(home,"config");Check(folder);
  var path=Path.Combine(folder,"config.json");Check(path);
  if(new FileInfo(path).Length>2097152)throw new InvalidDataException();
  var original=File.ReadAllBytes(path);
  bool bom=original.Take(3).SequenceEqual(new byte[]{239,187,191});
  byte[] body=original.Skip(bom?3:0).ToArray();
  string text=Utf8.GetString(body);
  if(text.Contains("\0")||!text.TrimEnd().EndsWith("}"))throw new InvalidDataException();
  var doc=Parse(body);
  var list=doc.SelectSingleNode("/root/plugins[@type='object']/enabledPlugins[@type='array']");
  if(list==null||doc.SelectNodes("//enabledPlugins").Count!=1)throw new InvalidDataException();
  foreach(XmlElement e in list.ChildNodes){
   if(e.GetAttribute("type")!="string")throw new InvalidDataException();
   if(e.InnerText==Plugin)return;
  }
  var item=doc.CreateElement("item");item.SetAttribute("type","string");item.InnerText=Plugin;
  list.PrependChild(item);
  byte[] result;
  using(var ms=new MemoryStream()){
   using(var w=JsonReaderWriterFactory.CreateJsonWriter(ms,Utf8,false,true)){doc.WriteTo(w);w.Flush();}
   result=ms.ToArray();
  }
  if(Parse(result).OuterXml!=doc.OuterXml)throw new InvalidDataException();
  var tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
  var backup=path+".scc-backup";
  if(File.Exists(backup))Check(backup);
  try{
   using(var output=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
    if(bom)output.Write(original,0,3);
    output.Write(result,0,result.Length);output.Flush(true);
   }
   if(!original.SequenceEqual(File.ReadAllBytes(path)))throw new IOException("Changed");
   File.Replace(tmp,path,backup);
  }finally{if(File.Exists(tmp))File.Delete(tmp);}
 }
 static int Main(string[] args){
  try{
   if(args.Length!=2)return 1;
   var steam=Path.GetFullPath(args[1]);Check(steam);Check(Path.Combine(steam,"steam.exe"));
   var home=Path.Combine(steam,"millennium");Check(home);
   if(args[0]=="enable"){Enable(home);return 0;}
   if(args[0]!="protect")return 2;
   var plugins=Path.Combine(home,"plugins");Directory.CreateDirectory(plugins);Check(plugins);
   var dir=Path.Combine(plugins,Plugin);Directory.CreateDirectory(dir);VerifyTree(dir);
   Lock(dir);return 0;
  }catch(Exception ex){Console.Error.WriteLine(ex.Message);return 3;}
 }
}
