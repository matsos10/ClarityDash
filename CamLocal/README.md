# CamLocal

App Android que mostra o vídeo das câmaras A9 (CamHi / YsxLite) **diretamente pela rede Wi-Fi de casa**, via RTSP, sem servidores externos.

## Segurança
- Só liga a IPs privados (192.168.x.x, 10.x.x.x, 172.16–31.x.x, 169.254.x.x); nomes de domínio e IPs públicos são recusados.
- Credenciais guardadas cifradas (AES-256-GCM, chave no Android Keystore); backup na nuvem desativado.
- Sem analytics, sem contas, sem cloud. Capturas de ecrã bloqueadas no visualizador.

## Uso
1. Telemóvel e câmara no mesmo Wi-Fi.
2. **Procurar na rede** → escolher o IP encontrado → preencher utilizador/palavra-passe (CamHi por omissão: `admin` / `admin`).
3. Caminho: `/11` (qualidade alta) ou `/12` (baixa). Se não funcionar, experimentar os outros da lista.

## Câmara com rede Wi-Fi própria (modo hotspot)
**Ligar à rede Wi-Fi da câmara** (Android 10+): a app liga-se à rede da câmara só para si, e o telemóvel mantém internet pelos dados móveis. Depois, **Procurar na rede** encontra a câmara.

Alternativa: na app oficial (CamHi/YsxLite), configurar a câmara para entrar no Wi-Fi de casa; aí funciona sem este modo.

## Limitação
Algumas A9 baratas só falam o protocolo P2P proprietário da app e não têm RTSP. Se a pesquisa não encontrar nada, a câmara não expõe stream local e esta app não a consegue ler.

## Compilar
`./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`
