const $=id=>document.getElementById(id);
const {roles,initial,roster}=data;
const labels=['Xanh','Đỏ'],colors=['blue','red'];
const fmt=(n,d=2)=>n.toLocaleString('vi-VN',{minimumFractionDigits:d,maximumFractionDigits:d});
const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
let ids=initial.slice(),teams=split(roster,ids),choices={};
function render(){
 const {sides,diff,band:b,pairs,count}=check(teams,choices);
 const done=count===10,lead=diff>0?0:1;
 const ratingGap=Math.abs(sides[0].rating-sides[1].rating);
 const alerts=pairs.filter(u=>u.alert).length;
 const verdict=b?('Nghiêng '+(b===2?'rõ':'nhẹ')+' về <span class="ink '+colors[lead]+'">'+labels[lead]+'</span>'):'Tổng điểm gần cân';
 const score=i=>'<div class="score '+colors[i]+'">Đội '+labels[i]+'<strong>'+fmt(sides[i].avg,sides[i].chosen===5?0:2)+'</strong><small>Rating TB '+fmt(sides[i].rating)+'</small></div>';
 $('source').textContent=(same(ids,initial)?'10 người buổi 15/12':'Nhóm tự chọn')+' · Chia lại theo BXH B sau 15/12/2026';
 const hint=alerts?'<span class="amber">'+alerts+' kèo lệch ít nhất 2 bậc</span> · '+pairs.map((p,i)=>p.alert?roles[i]:'').filter(Boolean).join(', '):
 done?'Cả 5 kèo đều chênh tối đa 1 bậc.':count?'Còn '+(10-count)+' người chưa chọn lane. Điểm tạm tính sẽ thay đổi theo lựa chọn.':'Rating TB lệch '+fmt(ratingGap)+' điểm. Ước tính theo sở trường khi mỗi người ưu tiên lane mạnh còn trống.';
 $('summary').innerHTML='<div class="summaryGrid">'+score(0)+'<div class="verdict"><small>'+(done?'Theo lane đã chọn':'Tạm tính')+' · '+count+'/10 đã chọn</small><h2>'+verdict+'</h2><span>Chênh '+fmt(Math.abs(diff),done?0:2)+' điểm sở trường</span></div>'+score(1)+'</div><div class="meter" aria-hidden="true"><i style="flex:'+sides[0].avg+'"></i><i style="flex:'+sides[1].avg+'"></i></div><div class="row"><p class="tip">'+hint+'</p><button id="rule">Xem cách tính ↓</button></div>';
 $('rule').onclick=()=>{$('how').open=true;$('how').scrollIntoView({block:'center'})};
 $('reset').disabled=!count;
 $('teams').innerHTML=teams.map((team,i)=>{
  const t=sides[i];
  const body=team.map(p=>'<tr><td><span class="slot">'+p.slot+'</span>'+p.name+'</td>'+p.grades.map((g,k)=>{
   const on=choices[p.id]===k,other=t.picked[k]&&!on;
   const msg=p.name+' · '+roles[k]+' · '+g+(other?' · '+t.picked[k].name+' đã chọn':on?' · Bỏ chọn':' · Chọn');
   return '<td><button class="grade '+g+'" id="pick-'+p.id+'-'+k+'" data-side="'+i+'" data-id="'+p.id+'" data-col="'+k+'" aria-pressed="'+on+'" title="'+msg+'" aria-label="'+msg+'" '+(other?'disabled':'')+'>'+g+'</button></td>';
  }).join('')+'</tr>').join('');
  const thin=t.thin.map(x=>x.able.length?roles[x.c]+' chỉ có '+x.able[0].name+' đạt B trở lên':roles[x.c]+' chỉ còn người hạng C');
  const weak=roles.filter((_,j)=>t.picked[j]?.grades[j]==='C');
  const missing=roles.filter((_,j)=>!t.picked[j]&&team.every(p=>level[p.grades[j]]<=2)&&!t.thin.some(x=>x.c===j));
  const info=[...thin,...(missing.length?['Không có bậc A/S ở '+missing.join(', ')]:[]),...(weak.length?['Đã chọn bậc C ở '+weak.join(', ')]:[])].join(' · ');
  return '<section class="panel card '+colors[i]+'"><div class="row"><h2 class="ink">Đội '+labels[i]+'</h2><span class="num">'+t.chosen+'/5 đã chọn</span></div><table aria-label="Sở trường đội '+labels[i]+'"><thead><tr><th>Suất · Tên</th>'+roles.map((r,j)=>'<th class="'+(t.picked[j]?'ink':'')+'">'+(j===4?'SP':r)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table><footer><div class="row"><span>'+(t.chosen<5?'Tối đa ':'')+'<strong>'+t.cover+'/5</strong> vị trí A/S</span><span>'+(t.chosen<5?'Khoảng điểm <strong>'+t.min+' – '+t.max:'Điểm sở trường <strong>'+t.avg+'/20')+'</strong></span></div>'+(info?'<p>'+info+'</p>':'')+'</footer></section>';
 }).join('');
 const comp=pairs.map(({p,q,gap,alert},k)=>{
  const line=(player,i)=>'<div class="row side '+colors[i]+'"><span class="ink">'+(player?player.name:'—')+'</span><strong>'+(player?player.grades[k]:'')+'</strong></div>';
  return '<div class="lane '+(alert?'warn':'')+'"><div class="row"><strong>'+roles[k]+'</strong><b>'+(gap===null?'':gap===0?'Ngang':(alert?'⚠ ':'')+Math.abs(gap)+' bậc')+'</b></div>'+line(p,0)+line(q,1)+'</div>';
 }).join('');
 $('pairs').innerHTML='<div class="row"><h3>Đối đầu theo vị trí</h3><small>'+(count?pairs.filter(p=>p.gap!==null).length+'/5 kèo đủ người':'Kèo lệch từ 2 bậc sẽ được đánh dấu')+'</small></div>'+(count?'<div class="lineup">'+comp+'</div>':'');
}
$('teams').onclick=e=>{
 const el=e.target.closest('button.grade');if(!el||el.disabled)return;
 const d=el.dataset;
 choices=toggle(teams[+d.side],choices,+d.id,+d.col);render();$(el.id).focus({preventScroll:true});
};
$('reset').onclick=()=>{choices={};render()};
const box=$('picker');
let draft=[];
function pickerState(){
 $('total').textContent=draft.length+'/10';
 $('apply').disabled=draft.length!==10;
 for(const el of $('list').querySelectorAll('input')){el.checked=draft.includes(+el.value);el.disabled=!el.checked&&draft.length===10}
}
$('change').onclick=()=>{
 draft=ids.slice();
 $('list').innerHTML=roster.map(p=>'<label><input type="checkbox" value="'+p.id+'">'+p.name+' <small>#'+p.rank+'</small></label>').join('');
 pickerState();box.showModal();
};
$('list').onchange=e=>{const id=+e.target.value;draft=e.target.checked?[...draft,id]:draft.filter(x=>x!==id);pickerState()};
$('default').onclick=()=>{draft=initial.slice();pickerState()};
$('apply').onclick=()=>{
 if(draft.length!==10)return;
 if(!same(ids,draft)){ids=draft.slice();teams=split(roster,ids);choices={};render()}
 box.close();
};
$('cancel').onclick=()=>box.close();
box.onclick=e=>{if(e.target!==box)return;const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()};
$('sim').innerHTML='<p>Mô phỏng 2.000 lượt, mỗi lượt 30 buổi với phương án B. Tỷ lệ bên dưới là số buổi có xác suất thắng của một đội nằm ngoài khoảng 40–60% theo mô hình, trong từng nhóm chênh điểm.</p>'+['Trước khi chọn lane','Sau khi chọn đủ lane'].map((label,i)=>'<p><strong>'+label+'</strong><br>'+stats[i].map((s,j)=>['Tối đa 1','Trên 1 đến dưới 3','Từ 3 trở lên'][j]+' · '+fmt(s.off/s.n*100,1)+'% ('+fmt(s.off,0)+'/'+fmt(s.n,0)+' buổi)').join('<br>')+'</p>').join('')+'<p>Mô phỏng dùng cùng bộ đánh giá sở trường và thêm dao động năng lực, phong độ. Các tỷ lệ này chỉ giúp thử ngưỡng cảnh báo, chưa được kiểm chứng bằng kết quả thi đấu của nhóm.</p>';
render();
