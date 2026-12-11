# ImoRadar — pesquisa de imóveis, terrenos e leilões (Android)

APK pronto a instalar: `release/ImoRadar.apk` (Android 8.0+).

Pesquisa em simultâneo, com os critérios do utilizador (comprar/arrendar, tipo, distrito, concelho,
preço, área, tipologia, palavras-chave):

- **Portais imobiliários:** Idealista, Imovirtual, SUPERCASA, Casa Sapo, OLX, CustoJusto
- **Leilões:** e-Leilões (Ordem dos Solicitadores), Portal das Finanças (vendas), Leilosoc, LC Premium

Cada página de pesquisa é carregada num WebView invisível no telemóvel; os anúncios são extraídos
(`app/src/main/assets/extract.js`: seletores por site → JSON-LD → heurística genérica) e filtrados
localmente. Resultados ordenáveis (preço, área, €/m²), favoritos, partilha e navegador interno.
Se um site pedir verificação anti-robô, tocar no nome dele nos resultados, concluir e pesquisar de novo.

## Compilar

```
echo "sdk.dir=/caminho/android-sdk" > local.properties
./gradlew assembleRelease   # -> app/build/outputs/apk/release/app-release.apk
```
