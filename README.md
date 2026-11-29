# nassauTickets

**Sistema Web de Controle de Atendimento para um Laboratório de Análises Clínicas.**
## Vídeo demonstrativo

[Baixar vídeo de demonstração do sistema](video_demo/demovideo.mp4)

## 1. Descrição

O **nassauTickets** é uma aplicação web desenvolvida para gerenciar a emissão de senhas, organizar filas e controlar o atendimento de clientes em guichês de um laboratório de análises clínicas.

O sistema permite que clientes emitam senhas de forma anônima, enquanto os atendentes realizam chamadas e acompanham os atendimentos. O gestor possui acesso às funcionalidades administrativas e aos relatórios.

## 2. Objetivo

Facilitar a organização do fluxo de atendimento do laboratório, respeitando as regras de prioridade, reduzindo conflitos na distribuição de senhas e permitindo acompanhar o andamento dos atendimentos.

## 3. Tecnologias utilizadas

### Frontend
- React
- TypeScript
- Vite
- CSS

### Backend
- Node.js 22
- Módulo HTTP nativo do Node.js
- SQLite (`node:sqlite`)
- JavaScript com módulos ES

### Ferramentas
- Git
- GitHub
- npm

## 4. Interface e experiência de uso

A interface foi organizada de acordo com os diferentes perfis de utilização do sistema:

- **Totem:** permite que o cliente emita sua senha sem precisar informar dados pessoais.
- **Painel:** apresenta as chamadas realizadas, destacando a senha mais recente e mantendo as chamadas anteriores visíveis.
- **Área do atendente:** permite chamar senhas, repetir chamadas, iniciar e finalizar atendimentos e registrar não comparecimentos.
- **Área do gestor:** disponibiliza funcionalidades administrativas, como cadastro de atendentes, gerenciamento de guichês e consulta de relatórios.

A aplicação possui layout responsivo, adaptado para computadores, tablets e celulares, além de elementos visuais de orientação, identificação do expediente e estado da conexão.

## 5. Funcionalidades

### Atendimento
- Emissão de senhas prioritárias (SP), gerais (SG) e para retirada de exames (SE).
- Organização das filas conforme o ciclo de prioridades.
- Chamada da próxima senha disponível.
- Identificação do guichê responsável.
- Repetição de chamadas.
- Início e finalização do atendimento.
- Registro de não comparecimento.
- Histórico das movimentações das senhas.

### Administração
- Autenticação de usuários.
- Perfis de gestor e atendente.
- Cadastro de atendentes.
- Cadastro e gerenciamento de guichês.
- Consulta de relatórios de atendimento.

### Painel público
- Exibição das chamadas recentes.
- Identificação da senha e do guichê.
- Reprodução de áudio das chamadas, mediante ativação pelo usuário.

## 6. Regras de funcionamento

O sistema utiliza três categorias de senhas:

| Sigla | Tipo | Descrição |
|---|---|---|
| SP | Prioritária | Atendimento prioritário |
| SE | Exames | Retirada de exames |
| SG | Geral | Atendimento geral |

O ciclo de prioridade implementado é:

**SP → SE → SP → SG**

Quando uma categoria não possui senhas disponíveis, o sistema pula essa categoria e verifica a próxima posição do ciclo.

O expediente padrão funciona das **07h às 17h**, considerando o fuso horário `America/Recife`.

As senhas que permanecem aguardando atendimento ao final do expediente são encerradas como não comparecimento. Atendimentos já iniciados podem ser concluídos normalmente.

O modo de demonstração permite testar o sistema fora do horário de funcionamento.

## 7. Instalação e execução

### Requisitos

- Node.js 22.13 ou superior.
- npm.
- Navegador atualizado.

### 1. Iniciar o backend

Abra um terminal na pasta do projeto:

```bash
cd backend
node server.mjs
```

O servidor será iniciado na porta `3001`, por padrão.

### 2. Iniciar o frontend

Abra outro terminal:

```bash
cd frontend
npm install
npm run dev
```

### 3. Acessar a aplicação

Abra o endereço disponibilizado pelo Vite:

```text
http://localhost:5173
```

O totem e o painel público podem ser acessados sem autenticação. As funcionalidades internas exigem login.

### 4. Modo de demonstração

Para testar o sistema fora do expediente, inicie o backend com a variável `DEMO_MODE=1`.

**Linux/macOS:**

```bash
cd backend
DEMO_MODE=1 node server.mjs
```

**Windows PowerShell:**

```powershell
cd backend
$env:DEMO_MODE="1"
node server.mjs
```

Esse modo permite utilizar o sistema independentemente do horário. Não deve ser utilizado em produção.

### 5. Credenciais iniciais

Credenciais disponibilizadas para demonstração:

| Perfil | Usuário | Senha |
|---|---|---|
| Gestor | gestor | Gestor123! |
| Atendente | atendente | Atende123! |

As credenciais devem ser substituídas em ambientes reais por meio das variáveis de ambiente `ADMIN_PASSWORD` e `STAFF_PASSWORD`, configuradas antes da primeira execução.

## 8. Arquitetura e decisões técnicas

O projeto utiliza uma arquitetura separada em frontend e backend.

**Frontend:** desenvolvido com React, TypeScript e Vite, sendo responsável pela interface e pela interação com os usuários.

**Backend:** desenvolvido em Node.js, utilizando o módulo HTTP nativo para disponibilizar uma API REST.

**Banco de dados:** SQLite, integrado ao Node.js por meio do módulo `node:sqlite`, responsável pela persistência dos dados.

### Comunicação

O frontend realiza requisições à API para consultar e atualizar as informações do sistema. O backend é responsável por validar as operações e manter o estado centralizado dos atendimentos.

A interface consulta as informações periodicamente para atualizar o painel e os dados apresentados aos usuários.

### Persistência e segurança

- Os dados dos atendimentos são armazenados no arquivo `backend/tickets.sqlite`.
- As sessões de autenticação são mantidas em memória.
- O reinício do servidor encerra as sessões existentes.
- As senhas dos usuários são armazenadas utilizando derivação criptográfica com `scrypt`.
- As operações de emissão e chamada utilizam transações SQLite para evitar conflitos na atualização das filas.

### Decisões de implementação

O React com TypeScript foi mantido no frontend, conforme a implementação adotada pelo grupo.

No backend, foi utilizado o módulo HTTP nativo do Node.js e SQLite como alternativa ao uso de Express e MySQL, facilitando a execução local e dispensando a instalação de um servidor de banco de dados externo.

O ciclo de prioridades foi implementado como **SP → SE → SP → SG**, respeitando a lógica definida para a distribuição das senhas.

## 9. Estrutura do projeto


```text
nassauTickets/
│
├── backend/
│   ├── server.mjs
│   ├── test.mjs
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── tsconfig.app.json
│   ├── tsconfig.node.json
│   ├── vite.config.ts
│   └── README.md
│
├── docs/
│   ├── branding/
│   │   └── identidade.md
│   ├── mer/
│   │   └── modelo.md
│   ├── mockups/
│   │   └── telas.md
│   ├── models/
│   │   └── uml/
│   │       └── diagramas.md
│   └── requirements/
│       ├── requisitos.md
│       ├── testes.md
│       ├── Atividade - Sistema para controle de atendimento.pdf
│       └── Sistema para controle de atendimento.pdf
│
├── Video_demo/
│   └── demovideo.mp4
│
├── .gitignore
├── LICENSE
└── README.md
```

*Observação: a estrutura acima representa a organização geral do projeto. Os arquivos e subdiretórios podem variar conforme as implementações realizadas pelo grupo.*

## 10. Testes e validação

O sistema deve ser validado considerando os seguintes cenários:

- Emissão de senhas das três categorias.
- Respeito ao ciclo de prioridades.
- Chamada da próxima senha disponível.
- Repetição de chamadas.
- Início e finalização de atendimentos.
- Registro de não comparecimento.
- Persistência dos dados após reiniciar o servidor.
- Autenticação dos perfis de gestor e atendente.
- Cadastro e gerenciamento de guichês e atendentes.
- Funcionamento fora do expediente com o modo de demonstração.
- Acesso simultâneo de diferentes atendentes.

As instruções complementares e os cenários de validação estão documentados na pasta `docs/requirements/`.

## 11. Branches

O repositório utiliza duas branches principais:

- **main:** versão principal e estável do projeto.
- **dev:** branch destinada ao desenvolvimento e à integração das alterações realizadas pelo grupo.

As implementações são realizadas na branch `dev` e posteriormente integradas à `main`.

## 12. Membros do grupo

| Nome | Matrícula | Papel |
|---|---|---|
| Jhoão Lucas | 01848181 | Scrum Master e Desenvolvedor |
| Caio Dourado | 01795587 | Desenvolvedor|
| Inaldo Neto | 01799355 | Desenvolvedor e Documentador |
| Thomas Victor | 01613686 | Tester |
| Matheus Jones | 01778060 | Desenvolvedor e Apresentador|

## 13. Licença

Este projeto está licenciado sob a licença MIT. Consulte o arquivo `LICENSE` para obter mais informações.
