# ClarityPass — gestor de passwords

Gestor de passwords cifrado de ponta a ponta (como o LastPass) para **Android (APK)**, **desktop (Windows, macOS, Linux)**, **extensão de browser (Chrome, Edge, Brave, Opera, Firefox)** e **web/PWA**, com importação do **LastPass** e do **Google Password Manager**.

## Funcionalidades

- **Segurança zero-knowledge**: AES-256-GCM, chave derivada da password mestra com PBKDF2-SHA256 (600 000 iterações). Nada sai do dispositivo sem estar cifrado.
- **Tipos de itens**: logins, notas seguras, cartões de pagamento e identidades (com CC, NIF, passaporte, morada…).
- Pastas, favoritos, pesquisa, ordenação, campos personalizados (visíveis/ocultos), anexos cifrados, lixo com restauro.
- **Histórico de passwords** por item e histórico do gerador.
- **Códigos 2FA (TOTP)** integrados (segredo ou `otpauth://`), com contagem decrescente.
- **Gerador**: passwords (comprimento, conjuntos, mínimos, sem ambíguos), frases-passe (lista EFF de 7776 palavras) e PIN.
- **Saúde das passwords**: fracas, reutilizadas, antigas, sites sem HTTPS e **verificação de fugas de dados** (Have I Been Pwned, k-anonimato).
- **Importar**: LastPass (incluindo notas seguras, cartões e moradas), Google Password Manager, Chrome/Edge/Brave/Opera, Firefox, Safari/Apple Passwords, Bitwarden (CSV/JSON), 1Password, Dashlane, KeePass/KeePassXC, CSV genérico e backups ClarityPass. Duplicados são ignorados.
- **Exportar**: backup cifrado, CSV e JSON (pede a password mestra).
- Bloqueio automático por inatividade, ao minimizar ou ao bloquear o computador; limpeza automática da área de transferência; itens protegidos que pedem a password mestra; alteração da password mestra; tema claro/escuro.
- **Sincronização** entre todos os dispositivos através do servidor ClarityPass (o servidor só guarda o cofre cifrado).
- **Extensão do browser**: sugestões junto aos campos de login, preenchimento com um clique, atalho `Ctrl+Shift+L`, gerar password no campo (`Ctrl+Shift+9` ou menu de contexto), aviso para **guardar/atualizar** logins, contador de logins no ícone.
- **Android**: preenchimento automático **noutras apps e no Chrome** (serviço de Autofill do Android, com impressão digital/PIN antes de preencher), guardar logins vindos de outras apps, desbloqueio biométrico, bloqueio de capturas de ecrã.
- **Desktop**: ícone na barra de tarefas, atalho global `Ctrl+Shift+P`, bloqueio ao bloquear o computador, proteção contra capturas de ecrã.

## Transferir as passwords do LastPass e do Google

1. **LastPass**: abra o LastPass → *Opções avançadas* → *Exportar* → *Ficheiro CSV*.
2. **Google**: abra <https://passwords.google.com> → *Definições* → *Exportar passwords*.
3. No ClarityPass: **Importar** → escolha a origem → selecione o ficheiro → *Importar*.
4. Apague o ficheiro CSV exportado (contém as passwords em texto simples).

## Obter as apps

As compilações são feitas automaticamente pelo GitHub Actions (`.github/workflows/build.yml`) em cada push. Em *Actions* → execução mais recente → *Artifacts*:

| Plataforma | Artefacto |
|---|---|
| Android | `claritypass-android-apk` → `ClarityPass.apk` |
| Windows | `claritypass-desktop-windows-latest` → instalador `.exe` e versão portátil |
| macOS | `claritypass-desktop-macos-latest` → `.dmg` |
| Linux | `claritypass-desktop-ubuntu-latest` → `.AppImage` e `.deb` |
| Browser | `claritypass-extensions-web` → `.zip` para Chrome/Edge e Firefox |

Ao criar uma tag `v1.0.0`, é publicada uma *Release* com todos os ficheiros.

### Instalar

- **Android**: copie o APK para o telemóvel e abra-o (permita "instalar apps desconhecidas"). Para preencher noutras apps: *Definições* da app → *Preenchimento automático noutras apps* → *Ativar*.
- **Chrome / Edge / Brave**: descompacte o `.zip` → `chrome://extensions` → ative *Modo de programador* → *Carregar sem compactação* → selecione a pasta.
- **Firefox**: `about:debugging` → *Este Firefox* → *Carregar extra temporário* (ou assine o `.zip` em addons.mozilla.org para instalação permanente).
- **Windows / macOS / Linux**: execute o instalador.

## Compilar localmente

```bash
npm test                 # testes do núcleo
npm run build            # dist/web + extensões (.zip)
npm start                # servidor de sincronização + versão web em http://localhost:8787

cd mobile && npm install && npm run apk:debug     # requer Android SDK + Java 21
cd desktop && npm install && npm run dist         # instaladores desktop
```

APK de produção assinado: crie os segredos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD` no repositório.

## Servidor de sincronização

```bash
docker build -t claritypass . && docker run -d -p 8787:8787 -v claritypass-data:/data claritypass
```

Coloque-o atrás de HTTPS (ex.: Caddy ou Nginx). Em cada dispositivo: *Definições* → *Sincronização* → indique o endereço do servidor e o email (primeiro dispositivo: *Criar conta*; restantes: ecrã inicial → *Já tenho conta*).

## Estrutura

```
src/          interface e núcleo partilhados (cripto, cofre, importadores, gerador, TOTP, auditoria, sync)
extension/    extensão de browser (Manifest V3): service worker + content script
mobile/       app Android (Capacitor) + serviço de Autofill nativo
desktop/      app desktop (Electron)
server/       servidor de sincronização sem dependências
tests/        testes do núcleo
```
