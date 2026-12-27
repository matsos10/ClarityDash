# ImoRadar — pesquisa de imóveis, terrenos e leilões (Android)

APK pronto a instalar: `release/ImoRadar.apk` (Android 8.0+).

## Fontes

| Site | Como é lido | Verificado com o site real |
|---|---|---|
| Imovirtual | JSON da página (`__NEXT_DATA__`) | sim |
| Casa Sapo | página (seletores) | sim |
| OLX | página (seletores) | sim |
| CustoJusto | página (heurística) | sim |
| ERA | página (seletores) | sim |
| Zome, KW Portugal, Coldwell Banker, Imóveis Montepio | página (seletores) | sim |
| iad Portugal | página (heurística) | sim |
| Leilosoc | JSON da página (`__NEXT_DATA__`) | sim |
| LC Premium | página (heurística) — lista processos, não imóveis | sim (desligado por omissão) |
| Idealista, SUPERCASA | página (seletores) | bloqueiam acessos de servidores; no telemóvel podem pedir verificação |
| e-Leilões | API JSON pública `/api/Eventos/` | não (inacessível a partir do servidor de testes) |
| RE/MAX, Caixa Imobiliário, Euro Estates | página (heurística) | não |
| Bidizi | página (heurística) | não — o site tem verificação anti-robô (Vercel) que bloqueia servidores; no telemóvel pode pedir verificação |
| Portal das Finanças, Citius, Millennium | só abrem o site (exigem login/formulário) | — |

## Funcionalidades

- Pesquisa simultânea em várias páginas de cada site (definível), com "Carregar mais".
- Filtros nos resultados sem nova pesquisa; ordenação por preço, área, €/m², descidas, fim de leilão.
- Duplicados entre sites agrupados ("Também em: …").
- Histórico de preços de cada anúncio (base de dados local Room) e destaque de descidas.
- Pesquisas guardadas com alertas em segundo plano (WorkManager) de anúncios novos e descidas de preço.
- Dados de leilão: valor base, valor mínimo, lance atual e data de fim.
- Mapa (OpenStreetMap) com coordenadas reais quando o site as fornece, ou aproximadas pela morada (Nominatim).
- URL de pesquisa de cada site editável nas Definições (marcadores `{op} {tipo} {local} {pmax} {pagina}`…).
- Pesquisa mais rápida: bloqueio de publicidade/estatísticas e extração adaptativa.

## Testes

```
./gradlew testReleaseUnitTest      # testes Kotlin (preços, leilões, filtros, duplicados, URLs)
node tools/test-extractor.js       # extrator contra páginas reais guardadas em tools/fixtures (requer playwright)
```

## Compilar e assinar

A assinatura usa `keystore.properties` (não versionado):

```
storeFile=keystore/imoradar-release.jks
storePassword=…
keyAlias=imoradar
keyPassword=…
```

Sem esse ficheiro, o APK é assinado com a chave de debug.

```
echo "sdk.dir=/caminho/android-sdk" > local.properties
./gradlew assembleRelease   # -> app/build/outputs/apk/release/app-release.apk
```
