# nassauTickets — Frontend

Interface web do sistema de controle de atendimento para um laboratório de análises clínicas.

## Tecnologias

- React
- TypeScript
- Vite
- CSS

## Funcionalidades

O frontend disponibiliza as interfaces necessárias para os diferentes perfis de utilização:

- **Totem:** emissão de senhas prioritárias (SP), gerais (SG) e para retirada de exames (SE).
- **Painel público:** acompanhamento das chamadas e identificação dos guichês.
- **Área do atendente:** gerenciamento das chamadas e realização dos atendimentos.
- **Área do gestor:** acesso às funcionalidades administrativas e aos relatórios.

## Requisitos

- Node.js 22.13 ou superior.
- npm.
- Backend do nassauTickets em execução.

## Instalação

Dentro da pasta `frontend`, execute:

```bash
npm install
```

## Execução em desenvolvimento

```bash
npm run dev
```

A aplicação estará disponível, por padrão, em:

```text
http://localhost:5173
```

## Compilação para produção

Para verificar os tipos e gerar a versão de produção:

```bash
npm run build
```

Para visualizar localmente a versão compilada:

```bash
npm run preview
```

## Comunicação com o backend

O frontend realiza requisições HTTP para a API REST disponibilizada pelo backend do projeto.

Antes de utilizar as funcionalidades que dependem do servidor, certifique-se de que o backend esteja em execução.

Por padrão, a API utiliza a porta `3001`.

## Estrutura geral

```text
frontend/
├── public/
├── src/
│   ├── components/
│   ├── services/
│   ├── types/
│   ├── App.tsx
│   ├── App.css
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

*Observação: a estrutura pode variar conforme a organização atual dos componentes e serviços do projeto.*

## Responsividade e acessibilidade

A interface foi desenvolvida para funcionar em computadores, tablets e celulares, considerando:

- Layout adaptável a diferentes tamanhos de tela.
- Elementos de navegação intuitivos.
- Formulários com identificação dos campos.
- Indicação visual de foco para navegação por teclado.
- Mensagens de orientação para o usuário.

## Projeto

O frontend faz parte do projeto acadêmico **nassauTickets**, desenvolvido para organizar e facilitar o atendimento em um laboratório de análises clínicas.
