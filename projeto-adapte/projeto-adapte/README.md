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
| `GET` | `/api/classes` | Professor ou administrador |
| `GET` | `/api/classes/<id>/students` | Professor ou administrador |
| `GET`, `POST` | `/api/evaluations` | Leitura: usuário autenticado; escrita: professor |
| `GET` | `/api/dashboard` | Usuário autenticado |
| `GET`, `PUT` | `/api/settings` | Administrador |
| `GET` | `/api/reports` | Professor ou administrador |
| `GET` | `/api/reports/export.csv` | Professor ou administrador |

Para criar usuários, `POST /api/users` recebe `name`, `email`, `password` e
`role` (`student`, `teacher` ou `admin`). Alunos podem receber `registration`
e uma turma por `class_id` ou `class_ids`; professores podem receber várias
turmas por `class_ids`.

As medições são armazenadas sem classificação automática. O formulário atual
não captura os dados demográficos e protocolares (como idade e sexo) usados
para selecionar faixas normativas PROESP; não se deve inferir classificação
sem esses dados e os critérios oficiais aprovados.

Para configurar a chave de sessão no PowerShell antes de iniciar:

```powershell
$env:ADAPTE_SECRET_KEY = "substitua-por-uma-chave-aleatoria-longa"
python -m backend.app
```
