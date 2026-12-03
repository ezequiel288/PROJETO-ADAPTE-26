document.addEventListener('DOMContentLoaded',()=>{
 const login=document.getElementById('loginForm');
 if(login) login.addEventListener('submit',e=>{e.preventDefault();alert('Este é um protótipo. Use um dos botões de perfil para navegar.');});
 const evalForm=document.getElementById('evaluationForm');
 if(evalForm) evalForm.addEventListener('submit',e=>{e.preventDefault();alert('Avaliação demonstrativa preenchida! Para salvar de verdade, será necessário conectar um backend e banco de dados.');evalForm.reset();});
 const settings=document.getElementById('settingsForm');
 if(settings) settings.addEventListener('submit',e=>{e.preventDefault();alert('Configurações demonstrativas. A persistência será implementada no backend.');});
 const search=document.getElementById('userSearch');
 if(search) search.addEventListener('input',()=>{document.querySelectorAll('#usersTable tbody tr').forEach(row=>row.style.display=row.innerText.toLowerCase().includes(search.value.toLowerCase())?'':'none');});
});
