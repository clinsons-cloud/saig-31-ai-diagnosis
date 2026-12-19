'use strict';
const assert=require('node:assert/strict');
const {samples,roles,question,propose,cleanClaim,permission}=require('../docs/diagnosis.js');
for(const [id,s] of samples.entries()){
 const r=propose(s.a)
 assert.equal(r.items.length,3)
 assert.match(r.reference[2],/^https:\/\//)
 assert.ok(r.reference[1].length>15)
 assert.equal(r.industry,id)
 assert.match(r.items[0].name,/老板/)
 assert.match(r.items[1].name,/销冠/)
 assert.ok(r.items[2].name.includes(['续约','验收','量房'][id]))
 for(const x of r.items){
   assert.equal(x.fees[0],3000*x.days[0])
   assert.equal(x.fees[1],3000*x.days[1])
   assert.ok(x.test&&x.owner&&x.input)
 }
 for(const role of roles){
    const a=Object.assign(s.a.slice(),{2:role})
    assert.equal(propose(a).role,role)
    assert.equal(new Set(a.map((_,n)=>question(a,n).q)).size,10)
    assert.equal(question(a,10),null)
 }
}
for(const v of ['能不能保证利润','每月多赚三万','ROI 翻番','多久回本','能帮我省下10万吗','每月多卖三套','每单少付500元','翻两番','营 收＋10%','年收入保证','稳赚','成本减半'])assert(!cleanClaim(v).includes(v),v)
for(const v of ['一年净赚50万','销售额增加一百万','每月能多成八单','一个月卖出100件','月销翻三倍','每日可省二人','多接十笔生意','明年GMV达到两百万'])assert(!cleanClaim(v).includes(v),v)
const revision=(changes)=>propose(Object.assign(samples[0].a.slice(),changes));
assert.ok(revision({4:'已授权脱敏纸质表格'}).first.days[0]>revision({}).first.days[0]);
const end=(...values)=>samples[0].a.slice(0,7).concat(values);
for(const [i,s] of samples.entries()){
 const a=s.a,d=propose(a);
 assert.deepEqual(d,propose(a.slice(0,7)));
 assert.deepEqual(d,propose([...a.slice(0,7),'微信号：test_wx','手机号：TEST_PHONE','愿意再聊']));
 assert.equal(d.pick,[0,2,1][i]);
 assert.equal(d.summary.length,3);
 assert.ok(d.summary.every(x=>x&&x.length<=100));
 assert.equal(d.example.length,4);
 assert.doesNotMatch(JSON.stringify(d),/夹在中间|逼着|example\.invalid|练习微信|只收报告/);
 assert.ok(d.scope&&d.reason&&d.next);
 for(const role of roles){
   const branch=Object.assign(s.a.slice(),{2:role});
   for(let n=0;n<10;n++){
    const q=question(branch.slice(0,n),n);
    assert.doesNotMatch(JSON.stringify(q),/决策人|谁签|有权签|谁拍板|定试点|预算|叫老板|拿下|签单|签字|审批|约上/);
    if(n===7)assert.match(q.q,/方案.*微信.*诊断报告/);
   }
 }
 assert.equal(permission(s.a).followStatus,['愿意再聊','只收报告','愿见面 · 时间待确认'][i]);
}
assert.equal(permission(end('不留微信','test1','可以再聊')).recorded,false);
for(const denial of ['不方便留联系方式','不要联系我','别加了','先不用','不想加微信','暂时不加','拒绝','请不要发报告','没有同意加微信','我不授权你联系']){
 const a=end(denial,'讲例子','愿意再聊');
 assert.ok(permission(a).stop,denial);
 assert.doesNotMatch(question(a.slice(0,8),8).q,/微信|手机|邮箱|短信/);
 assert.doesNotMatch(question(a.slice(0,9),9).q,/回访|再跟您/);
 assert.ok(!permission(a).again);
}
for(const maybe of ['稍后再给','暂不确定','未同意','等会儿再说','我考虑一下','可以吗？','有微信','']){
 assert.ok(!permission(end(maybe,'test_wx','同意再聊')).again,maybe);
}
for(const info of ['待确认','没有给','稍后给你','', '还没加上','同意','不方便留联系方式']){
 assert.ok(!permission(end('同意加微信',info,'可以再聊')).recorded,info);
}
for(const no of ['只收报告','我自己联系你','不需要再聊','先看报告','没同意回访','不要回访','再说','可以再聊吗？','不方便回访','还是别联系我了','']){
 assert.ok(!permission(end('同意加微信','case_demo',no)).again,no);
}
const early=end();early[1]='我不留任何联系方式，先介绍下。';
assert.doesNotMatch(question(early,7).q,/微信|电话号|邮箱/);
assert.ok(permission(end('微信号：demo_wx01','','可以')).again);
assert.ok(!permission(end('我来加您','稍后由我添加','可以')).recorded);
assert.ok(permission(end('我来加您','已加微信','同意再聊')).recorded);
assert.ok(permission(end('不想加微信，发到邮箱吧','demo@example.invalid','只收报告')).recorded);
assert.ok(!permission(end('用邮箱收报告','abc','可以')).recorded);
assert.ok(!permission(end('用短信收报告','abc','可以')).recorded);
assert.ok(permission(end('可以加微信，但不想回访','test_wx','')).onlyReport);
assert.doesNotMatch(question(end('可以加微信，但不想回访','test_wx'),9).q,/再跟您/);
assert.ok(!permission(end('可以加微信','test_wx','不用发了')).receipt);
assert.ok(permission(end('可以加微信','微信号是 hello123','可以再次联系')).again);
assert.equal(question([],0).title,'来电缘由');
assert.equal(propose([]).items.length,3);
assert.equal(permission(Array(10).fill('')).recorded,false);
assert.match(propose([]).reason,/缺少/);
console.log('3 行业、6 角色、10 问、3 项报价与收益红线、报告隔离、接收及回访意愿分开验证通过');
assert.ok(permission(end('case@example.invalid','只听做法','只收报告')).recorded);
assert.ok(!permission(end('没有同意加微信','case_wx','可以')).recorded);
assert.ok(propose(Object.assign(samples[0].a.slice(),{6:'我更关心另一点'})).correction);
