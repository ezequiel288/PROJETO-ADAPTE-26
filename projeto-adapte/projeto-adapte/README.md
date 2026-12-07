# Backend do Projeto Adapte

Aplicação Flask com SQLite integrada às páginas HTML deste diretório. O
backend segue MVC com separação em três camadas: apresentação (views e
controllers), negócio (services) e dados (repositories e Database).

## Arquitetura

```text
Front-end HTML/JS (View)
        ↓
backend/presentation/views.py e controllers.py (Controller)
        ↓
backend/business/services.py (Regras de negócio)
        ↓
backend/data/repositories.py e database.py (Model / persistência SQLite)
```

- **View:** as páginas HTML e `app.js` permanecem no diretório do front-end;
  `presentation/views.py` as entrega pelo Flask.
- **Controller:** `presentation/controllers.py` recebe requisições HTTP,
  aplica autenticação/permissões e formata as respostas da API.
- **Negócio:** `business/services.py` valida e executa as operações da
  aplicação sem depender das rotas HTTP.
- **Dados/Model:** `data/repositories.py` consulta e persiste entidades;
  `data/database.py` define o esquema, transações e inicialização SQLite.
- **Composição:** `app.py` cria as dependências e conecta as camadas.

## Executar localmente

Abra o terminal nesta pasta (`projeto-adapte\projeto-adapte`) e execute:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m backend.app
```

Abra http://127.0.0.1:5000. As tabelas SQLite são criadas automaticamente em
`backend\instance\adapte.sqlite3` na primeira inicialização.

Para validar a API:

```powershell
python -m unittest backend.test_app
```

## Deploy de demonstração no Render

O arquivo `../../render.yaml` configura um serviço web no plano gratuito do
Render para demonstração. Ele instala as dependências, inicia o Flask com
Gunicorn, gera uma chave de sessão e usa o banco fictício
`backend\data\render_demo.sqlite3`. O app também detecta o ambiente Render:
se as variáveis do Blueprint não estiverem configuradas, usa esse snapshot,
não cria contas de exemplo adicionais e ativa cookies seguros por HTTPS.

1. Envie o repositório ao GitHub. Não inclua o banco local de dados reais;
   `backend\instance\` já está ignorado pelo Git. O snapshot fictício
   `backend\data\render_demo.sqlite3` é incluído para iniciar a demonstração.
2. No Render, escolha **New > Blueprint**, conecte o repositório e selecione o
   `render.yaml` na raiz.
3. Aguarde o deploy e abra o endereço público gerado pelo Render.

Esse perfil é apenas para demonstração: o banco incluído contém somente os
registros fictícios confirmados para o teste. O plano gratuito usa
armazenamento temporário, então alterações feitas no site podem ser perdidas
em reinicializações ou novos deploys, quando o banco volta ao arquivo inicial.
Não use dados reais de alunos nele. Para produção, configure armazenamento
persistente ou um banco gerenciado e revise os requisitos de privacidade antes
de publicar.

## Contas iniciais de demonstração

O banco vazio é preenchido com contas e dados de exemplo:

| Perfil | E-mail | Senha |
|---|---|---|
| Aluno | `aluno@exemplo.com` | `Aluno@2026` |
| Professor | `professor@exemplo.com` | `Professor@2026` |
| Administrador | `admin@exemplo.com` | `Admin@2026` |

As senhas são armazenadas com hash. Os usuários iniciais são exclusivamente
para desenvolvimento; troque-as e configure `ADAPTE_SECRET_KEY` antes de
qualquer implantação. O servidor Flask embutido também é apenas para
desenvolvimento.

## API

As respostas são JSON e erros têm o formato `{"error": "..."}`. A autenticação
usa sessão/cookie HTTP-only; os endpoints de escrita e dados pessoais exigem
login e verificam o perfil.

| Método | Caminho | Acesso |
|---|---|---|
| `GET` | `/api/health` | Público |
| `POST` | `/api/login` | Público |
| `POST` | `/api/logout` | Sessão ativa |
| `GET` | `/api/me` | Sessão ativa |
| `GET`, `POST` | `/api/users` | Administrador |
| `PUT` | `/api/users/<id>/proesp-profile` | Administrador |
| `GET` | `/api/classes` | Professor ou administrador |
| `GET` | `/api/classes/<id>/students` | Professor ou administrador |
| `GET`, `POST` | `/api/evaluations` | Leitura: usuário autenticado; escrita: professor |
| `GET` | `/api/evaluations/<assessment_id>` | Avaliação específica, respeitando as permissões do aluno/turma |
| `PUT`, `DELETE` | `/api/evaluations/<assessment_id>` | Professor responsável |
| `POST` | `/api/evaluations/<assessment_id>/publish` | Publicar e enviar ao aluno |
| `GET` | `/api/dashboard` | Usuário autenticado |
| `GET`, `PUT` | `/api/settings` | Administrador |
| `GET` | `/api/reports` | Professor ou administrador |
| `GET` | `/api/reports/export.csv` | Professor ou administrador |

`POST /api/evaluations` aceita várias medidas no mesmo envio por meio de
`class_id`, `student_id`, `evaluation_date`, `observations` (opcional) e uma
lista não vazia `measurements` com `evaluation_type`, `result` e `unit`.
O envio inteiro representa uma única avaliação, agrupando todos os indicadores
no histórico e nos relatórios; o lote é salvo por completo ou rejeitado sem
gravação parcial. O formato antigo de medida única continua aceito.
Quando uma medida não informa `evaluation_type`, ela recebe o tipo
padrão `Avaliação física`. Na tela, o tipo é preenchido automaticamente a
partir do indicador medido.

A página de relatórios do professor exibe os registros e totais conforme os
filtros selecionados. O botão **Gerar PDF** abre a impressão do navegador; use
**Salvar como PDF** para baixar o relatório. O aluno pode abrir o relatório de
cada avaliação em **Minhas avaliações** e usar a mesma opção para visualizar ou
salvar o PDF individual.

Para criar usuários, `POST /api/users` recebe `name`, `email`, `password` e
`role` (`student`, `teacher` ou `admin`). Alunos também informam `birth_date`
(AAAA-MM-DD) e `proesp_sex` (`male` ou `female`) para habilitar as classificações
por idade. O administrador pode preencher ou corrigir esses dados em
`PUT /api/users/<id>/proesp-profile`. Alunos podem receber `registration` e uma
turma por `class_id` ou `class_ids`; professores podem receber várias turmas
por `class_ids`.

Na base de demonstração, os alunos têm datas de nascimento fictícias e
aproximadas conforme a série, apenas para exemplificar a classificação por
idade. Elas não substituem dados reais. O sexo de referência não é inferido e
deve ser informado pelo administrador.

As classificações visíveis nos relatórios são resumidas estritamente em
“Zona saudável” ou “Zona de risco”; sem medição ou dados suficientes, o campo
fica como “—”. Quando há corte publicado aplicável, o sistema usa a referência
correspondente. Para medidas sem faixa oficial adequada, usa aproximações
internas solicitadas para facilitar a leitura; elas não são diagnóstico clínico.
O resultado geral é “Zona de risco” somente quando há mais indicadores
classificáveis em risco do que saudáveis; em caso de empate, é “Zona saudável”.
Indicadores sem dados suficientes não entram nesse resumo.
Na tela “Nova avaliação”, cada resultado recebe essa zona em tempo real e o
resumo geral é provisório até salvar a avaliação.

- Peso e altura geram o IMC. Dos 6 aos 17 anos, usa-se o limite superior
  PROESP-Br por idade/sexo e um limite inferior aproximado: 13,5 antes dos 10
  anos, 14 dos 10 aos 13 e 15 dos 14 aos 17. A partir dos 18 anos, usa-se
  18,5 a menos de 25 kg/m². O IMC é triagem, não diagnóstico.
- Circunferência abdominal e altura geram a relação cintura-estatura (RCE);
  abaixo de 0,5 é exibida como zona saudável. O IMC não estima gordura corporal.
- Flexibilidade, resistência abdominal, corrida de 6 minutos e arremesso de
  medicine ball usam os cortes do [Manual PROESP-Br 2021](https://proespbr-oficial.lovable.app/docs/manual-proesp-2021.pdf),
  conforme idade/sexo dos 6 aos 17 anos. Salto horizontal e agilidade usam os
  níveis do [Manual Interativo PROESP-Br](https://proespbr-manual.lovable.app/testes);
  “Bom” ou superior é resumido como saudável e os níveis inferiores como risco.
- FC de repouso usa faixas aproximadas por idade: 80–120 bpm antes dos 6 anos,
  75–115 aos 6, 70–110 dos 7 aos 9 e 60–100 a partir dos 10.
- Pressão é avaliada com sistólica e diastólica juntas. As faixas indicativas
  são 80–110/50–70 antes dos 6 anos, 85–115/50–75 dos 6 aos 9,
  90–119/55–79 dos 10 aos 12 e 90–119/60–79 a partir dos 13.
- Gordura corporal exige valor medido em porcentagem; limites aproximados por
  idade/sexo: homens 8–25% (<18), 6–24% (18–39), 11–25% (40–59), 13–27%
  (60+); mulheres 16–32%, 14–31%, 23–34% e 24–36%, respectivamente.
- Massa muscular exige peso corporal e massa muscular medidos em kg. A razão
  entre eles usa faixas aproximadas: homens 35–65% (<18) e 38–65% (18+);
  mulheres 25–55% (<18) e 28–55% (18+).
- Preensão manual exige kg/kgf. Limites inferiores aproximados por idade/sexo:
  homens 8/15/25/27 kg e mulheres 7/12/18/16 kg para as faixas <10, 10–13,
  14–17 e 18+ anos. Os valores adultos coincidem com o limiar de triagem
  EWGSOP2, não diagnosticam sarcopenia.
- VO₂máx exige valor medido em ml/kg/min. Limites inferiores aproximados por
  idade/sexo para <13, 13–17, 18–39, 40–59 e 60+ anos: homens 40/42/35/30/25;
  mulheres 35/35/27/25/20.

Gordura corporal e VO₂máx nunca são inferidos pelo IMC ou pela FC de repouso.
Os resultados fora das faixas aproximadas são apresentados apenas como
“Zona de risco” e devem ser interpretados por um profissional.

Referências adicionais: [NICE NG246 — relação cintura-estatura](https://www.nice.org.uk/guidance/ng246/chapter/identifying-and-assessing-overweight-obesity-and-central-adiposity)
e [consenso EWGSOP2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6322506/).

As novas avaliações são salvas como rascunho e aparecem nos relatórios do
professor. A ação “Enviar ao aluno” publica o registro; avaliações em rascunho
não ficam visíveis na área do aluno.

Para configurar a chave de sessão no PowerShell antes de iniciar:

```powershell
$env:ADAPTE_SECRET_KEY = "substitua-por-uma-chave-aleatoria-longa"
python -m backend.app
```
