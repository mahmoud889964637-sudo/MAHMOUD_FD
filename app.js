(() => {
"use strict";
const cfg=window.MAHMOUD_FD_CONFIG||{};
const configured=cfg.supabaseUrl?.startsWith("https://")&&!cfg.supabaseUrl.includes("YOUR-PROJECT")&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.includes("YOUR_");
const $=id=>document.getElementById(id);
const views=["dashboard","courses","account","admin","lessonView"];
let db=null,user=null,profile=null,courses=[];
let signup=false;
function toast(s){$("toast").textContent=s;$("toast").style.display="block";setTimeout(()=>$("toast").style.display="none",3500)}
function showView(v){views.forEach(x=>$(x).hidden=x!==v);if(v==="courses")loadCourses();if(v==="admin")loadAdmin();if(v==="dashboard")loadDashboard()}
function authMode(isSignup){signup=isSignup;$("nameLabel").hidden=!signup;$("fullName").required=signup;$("authSubmit").textContent=signup?"إنشاء الحساب":"دخول";$("showLogin").classList.toggle("active",!signup);$("showSignup").classList.toggle("active",signup);$("authMsg").textContent=""}
function showAuth(){ $("auth").hidden=false;$("pending").hidden=true;$("app").hidden=true;$("logout").hidden=true}
async function start(){
$("year").textContent=new Date().getFullYear();
if(!configured){showAuth();$("authMsg").textContent="قبل التشغيل: أضف رابط Supabase ومفتاح anon في config.js، ثم نفّذ ملف قاعدة البيانات المرفق.";return}
db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
const {data:{session}}=await db.auth.getSession();
if(session) await acceptSession(session.user);
db.auth.onAuthStateChange((_event,session)=>{if(session)acceptSession(session.user);else{user=null;profile=null;showAuth()}});
}
async function acceptSession(u){
user=u;
const {data,error}=await db.from("profiles").select("*").eq("id",u.id).single();
if(error||!data){toast("تعذر تحميل ملف الحساب.");return}
profile=data;$("auth").hidden=true;$("logout").hidden=false;
if(profile.status!=="approved"&&profile.role!=="admin"){$("pending").hidden=false;$("app").hidden=true;return}
$("pending").hidden=true;$("app").hidden=false;$("adminNav").hidden=profile.role!=="admin";
$("hello").textContent="أهلاً، "+(profile.full_name||"طالبنا العزيز");
$("profileInfo").textContent=`الاسم: ${profile.full_name||"—"} | رقم الموبايل: ${profile.phone||u.phone||"—"} | حالة الحساب: ${profile.status==="approved"?"مفعّل":"قيد المراجعة"}`;
showView("dashboard");
}
$("showLogin").onclick=()=>authMode(false);$("showSignup").onclick=()=>authMode(true);
function normalizeEgyptianPhone(value){
let p=String(value||"").replace(/[\\s()-]/g,"");
if(/^01[0125]\\d{8}$/.test(p)) p="+20"+p.slice(1);
else if(/^201[0125]\\d{8}$/.test(p)) p="+"+p;
p = p.replace(/\D/g, "");
if (p.startsWith("20")) p = p.slice(2);
if (!/^01[0125]\d{8}$/.test(p)) {
  throw new Error("اكتب رقم موبايل مصري صحيحًا، مثال: 01012345678");
}
return "+2" + "0" + p;
}

$("authForm").onsubmit=async e=>{
e.preventDefault();
if(!db){toast("أكمل إعداد Supabase أولاً.");return}
$("authSubmit").disabled=true;

try{
const phone=normalizeEgyptianPhone($("phone").value);
const email=phone.replace(/\D/g,"")+"@example.com";
const password=$("password").value;

if(signup){
const {data,error}=await db.auth.signUp({
  email,
  password,
  options:{
    data:{
      full_name:$("fullName").value.trim(),
      phone:phone
    }
  }
});
if(error)throw error;

$("authMsg").textContent=data.session
?"تم إنشاء الحساب. انتظر موافقة الإدارة."
:"لم يتم إنشاء جلسة. راجع إعداد تأكيد البريد الإلكتروني.";

}else{
const {data,error}=await db.auth.signInWithPassword({
  email,
  password
});
if(error)throw error;
await acceptSession(data.user);
}

}catch(err){
$("authMsg").textContent=err.message||"حدث خطأ.";
}finally{
$("authSubmit").disabled=false;
}
};

$("logout").onclick=async()=>{await db.auth.signOut();showAuth()};
$("refreshStatus").onclick=async()=>{if(user)await acceptSession(user)};
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
$("backCourses").onclick=()=>showView("courses");
async function loadCourses(){
const {data,error}=await db.from("courses").select("id,title,description,created_at").eq("published",true).order("created_at",{ascending:false});
if(error){toast(error.message);return}courses=data||[];
const term=($("courseSearch").value||"").toLowerCase();
const list=courses.filter(c=>(c.title+" "+(c.description||"")).toLowerCase().includes(term));
$("courseList").innerHTML="";list.forEach(c=>$("courseList").append(courseCard(c)));
}
function courseCard(c){const d=document.createElement("article");d.className="course-card";const h=document.createElement("h3");h.textContent=c.title;const p=document.createElement("p");p.textContent=c.description||"محتوى تعليمي";const b=document.createElement("button");b.className="primary";b.textContent="عرض الدروس";b.onclick=()=>openCourse(c);d.append(h,p,b);return d}
$("courseSearch").addEventListener("input",loadCourses);
async function openCourse(c){
const {data,error}=await db.from("lessons").select("id,title,content,sort_order").eq("course_id",c.id).order("sort_order");
if(error){toast(error.message);return}
$("lessonCourseTitle").textContent=c.title;$("lessonMenu").innerHTML="";$("lessonBody").textContent="اختر درسًا من القائمة.";
(data||[]).forEach((l,i)=>{const b=document.createElement("button");b.textContent=`${i+1}. ${l.title}`;b.onclick=()=>{$("lessonBody").textContent=l.content||"لا يوجد محتوى نصي لهذا الدرس.";};$("lessonMenu").append(b)});
showView("lessonView");
}
async function loadDashboard(){
await loadCourses();$("recentCourses").innerHTML="";courses.slice(0,3).forEach(c=>$("recentCourses").append(courseCard(c)));
$("statCourses").textContent=courses.length;
const {count}=await db.from("lesson_completions").select("*",{count:"exact",head:true}).eq("student_id",user.id);
$("statLessons").textContent=count||0;
const {count:qcount}=await db.from("quiz_attempts").select("*",{count:"exact",head:true}).eq("student_id",user.id);
$("statQuizzes").textContent=qcount||0;
}
async function loadAdmin(){
if(profile?.role!=="admin"){toast("غير مصرح لك بدخول الإدارة.");showView("dashboard");return}
const {data:users,error}=await db.from("profiles").select("id,full_name,phone,status,created_at").eq("status","pending").order("created_at");
if(error){toast(error.message);return}
$("pendingUsers").innerHTML="";
(users||[]).forEach(u=>{const row=document.createElement("div");row.className="user-row";const span=document.createElement("span");span.textContent=(u.full_name||"طالب")+(u.phone?" — "+u.phone:"");const b=document.createElement("button");b.className="primary";b.textContent="تفعيل الحساب";b.onclick=async()=>{const {error}=await db.from("profiles").update({status:"approved"}).eq("id",u.id);if(error)toast(error.message);else{toast("تم تفعيل الحساب");loadAdmin()}};row.append(span,b);$("pendingUsers").append(row)});
const {data:cs}=await db.from("courses").select("id,title,published").order("created_at",{ascending:false});$("adminCourses").innerHTML="";
(cs||[]).forEach(c=>{const r=document.createElement("div");r.className="user-row";const s=document.createElement("span");s.textContent=c.title+(c.published?" — منشورة":" — مخفية");const b=document.createElement("button");b.textContent=c.published?"إخفاء":"نشر";b.onclick=async()=>{const {error}=await db.from("courses").update({published:!c.published}).eq("id",c.id);if(error)toast(error.message);else loadAdmin()};r.append(s,b);$("adminCourses").append(r)});
}
$("courseForm").onsubmit=async e=>{e.preventDefault();if(profile?.role!=="admin")return;const {error}=await db.from("courses").insert({title:$("newCourseName").value.trim(),description:$("newCourseDesc").value.trim(),created_by:user.id,published:true});if(error)toast(error.message);else{$("courseForm").reset();toast("تمت إضافة المادة");loadAdmin()}};
start();
})();
