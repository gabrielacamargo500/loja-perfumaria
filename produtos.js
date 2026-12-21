/**
 * =====================================================================
 *  CATÁLOGO — MAISON ROSALIE
 * =====================================================================
 *  ⚠️  MODO TESTE ATIVO: todos os perfumes estão em R$ 1,00 e frete R$ 0,00
 *      para você testar o pagamento real na InfinitePay gastando apenas R$ 1,00.
 *      Depois do teste, restaure os preços e o frete reais aqui!
 *
 *  Este arquivo é compartilhado entre o site e o servidor (/api).
 *  Salve e envie para o GitHub/Netlify para publicar novos preços.
 * =====================================================================
 */

(function (root) {
  "use strict";

  const LOJA_CONFIG = {
    nome: "Maison Rosalie",
    slogan: "Parfumerie de Jardin",
    // Temporariamente grátis para o teste de R$ 1,00 (antes: freteGratisAcima 299.0, valorFrete 19.9)
    freteGratisAcima: 1.0,
    valorFrete: 0.0,
    // Cupom promocional (deixe "" para desativar)
    cupomCodigo: "PRINCESA10",
    cupomDesconto: 10,
    // Limite de segurança por item
    maxUnidadesPorItem: 10
  };

  const PRODUTOS = [
    {
      id: "cha-das-rosas",
      nome: "Chá das Rosas",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Floral",
      selo: "Favorito da Corte",
      estoque: 14,
      imagem: "assets/cha-das-rosas.jpg",
      resumoNotas: "Rosa de Damasco · Chá branco · Pétalas de lichia",
      descricao:
        "Uma tarde de chá servida em porcelana com bordas douradas. Rosas recém-colhidas encontram o chá branco e um toque de lichia, deixando na pele um rastro romântico, delicado e luminoso.",
      notas: {
        topo: "Lichia, bergamota e gotas de orvalho",
        coracao: "Rosa de Damasco, peônia e chá branco",
        fundo: "Almíscar de seda, cashmeran e baunilha suave"
      }
    },
    {
      id: "jardim-antonieta",
      nome: "Jardim de Antonieta",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Floral",
      selo: "Edição Real",
      estoque: 9,
      imagem: "assets/jardim-antonieta.jpg",
      resumoNotas: "Íris empoada · Macaron de framboesa · Violeta",
      descricao:
        "Inspirado nos jardins secretos de Versalhes: íris empoada como pó de arroz, violetas açucaradas e um macaron de framboesa esquecido sobre a mesa. Elegante, nostálgico e majestoso.",
      notas: {
        topo: "Framboesa, mandarina rosada e pimenta-rosa",
        coracao: "Íris, violeta e flor de amêndoa",
        fundo: "Pó de arroz, sândalo cremoso e heliotropo"
      }
    },
    {
      id: "pomar-morangos",
      nome: "Pomar de Morangos",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Frutado",
      selo: "Novo",
      estoque: 18,
      imagem: "assets/pomar-morangos.jpg",
      resumoNotas: "Morango silvestre · Chantilly · Flor de laranjeira",
      descricao:
        "Uma cesta de vime com morangos silvestres colhidos ao amanhecer, servidos com chantilly fresco em um piquenique no campo. Doce, alegre e aconchegante como um domingo de primavera.",
      notas: {
        topo: "Morango silvestre, groselha e limão-siciliano",
        coracao: "Flor de laranjeira, jasmim e creme de leite",
        fundo: "Chantilly, almíscar branco e fava tonka"
      }
    },
    {
      id: "orvalho-bosque",
      nome: "Orvalho do Bosque",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Herbal",
      selo: "",
      estoque: 12,
      imagem: "assets/orvalho-bosque.jpg",
      resumoNotas: "Lírio-do-vale · Folhas verdes · Musgo macio",
      descricao:
        "Um passeio de manhã pelo bosque encantado, com a grama ainda molhada e lírios-do-vale escondidos sob as árvores. Fresco, verde e sereno como um conto de fadas.",
      notas: {
        topo: "Folhas de violeta, pera verde e gálbano",
        coracao: "Lírio-do-vale, chá verde e magnólia",
        fundo: "Musgo de carvalho, cedro branco e âmbar leve"
      }
    },
    {
      id: "porcelana-perolas",
      nome: "Porcelana & Pérolas",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Gourmand",
      selo: "Assinatura",
      estoque: 7,
      imagem: "assets/porcelana-perolas.jpg",
      resumoNotas: "Almíscar de seda · Arroz-doce · Baunilha de Madagascar",
      descricao:
        "A assinatura da Maison: limpo como lençóis de linho, cremoso como arroz-doce e precioso como um colar de pérolas guardado em uma caixinha de joias. Perfume de pele, íntimo e inesquecível.",
      notas: {
        topo: "Aldeídos suaves, pera e flor de algodão",
        coracao: "Leite de arroz, íris e flor de cerejeira",
        fundo: "Baunilha de Madagascar, almíscar e sândalo"
      }
    },
    {
      id: "mel-camomila",
      nome: "Mel de Camomila",
      preco: 1.0,
      volume: "50 ml",
      categoria: "Herbal",
      selo: "",
      estoque: 15,
      imagem: "assets/mel-camomila.jpg",
      resumoNotas: "Camomila · Mel dourado · Leite morno",
      descricao:
        "O conforto de uma xícara de camomila com mel antes de dormir, perto da janela de uma casinha de campo. Suave, dourado e abraçável — o perfume mais cozy da coleção.",
      notas: {
        topo: "Camomila, mandarina e flor de tília",
        coracao: "Mel de acácia, feno e mimosa",
        fundo: "Leite morno, benjoim e almíscar cremoso"
      }
    }
  ];

  // Funciona tanto no navegador (window) quanto no servidor (Node / Vercel)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { LOJA_CONFIG, PRODUTOS };
  } else {
    root.LOJA_CONFIG = LOJA_CONFIG;
    root.PRODUTOS_PADRAO = PRODUTOS;
  }
})(typeof window !== "undefined" ? window : globalThis);
