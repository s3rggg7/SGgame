const GAMES = [
  {
    id: "sbk-training",
    title: "SBK Training",
    genre: "Arcade",
    cover: "assets/sbk-training-mark.svg",
    coverMode: "contain",
    downloadUrl: "downloads/sbk-training.apk",
    downloadSize: "59,2 МБ",
    collectibleCards: [
      { rarity: "common", name: "Первая тренировка", description: "Первая тренировка начинается с простых бросков и большого желания победить.", cover: "assets/sbk-training-first-practice-clean.svg", coverMode: "contain" },
      { rarity: "rare", name: "Точный бросок", description: "Точный бросок может изменить ход матча — главное, попасть в корзину.", cover: "assets/sbk-training-accurate-shot-clean.svg", coverMode: "contain" },
      { rarity: "legendary", name: "Звезда СБК", description: "Звезда СБК ведёт команду к победе и не промахивается в решающий момент.", cover: "assets/sbk-training-star-clean.svg", coverMode: "contain" }
    ],
    screenshots: [],
    short: "Тренируй меткость, выбирай любимого игрока СБК и становись настоящим снайпером.",
    description: "SBK Training — почувствуй себя игроком команды СБК, оттачивай броски и прокачивай свой AIM. Выбирай любимого игрока, тренируй меткость и становись настоящим снайпером!",
    features: [
      "Реалистичная атмосфера баскетбола",
      "Тренировка меткости и бросков",
      "Большой выбор игроков СБК"
    ]
  },
  {
    id: "cookies-and-crabs",
    title: "Cookies&Crabs",
    genre: "Platform",
    cover: "assets/cookies-and-crabs-cover.jpeg",
    downloadUrl: "downloads/Cookies%26Crabs.apk",
    downloadSize: "93,1 МБ",
    collectibleCards: [
      { rarity: "common", name: "Печенька", description: "Печенька — герой с большим сердцем и началом большого приключения.", cover: "assets/cookies-and-crabs-cookie.webp" },
      { rarity: "rare", name: "Крабовый рыцарь", description: "Крабовый рыцарь — грозный страж побережья. Пройти мимо него будет непросто.", cover: "assets/cookies-and-crabs-crab-knight.webp" },
      { rarity: "legendary", name: "Король печенья", description: "Король печенья — легендарный герой, которому не страшны даже самые опасные крабы.", cover: "assets/cookies-and-crabs-king.webp" }
    ],
    screenshots: [],
    short: "Спаси свою девушку от крабов, преодолевай опасные препятствия и проходи уровни в захватывающем платформере.",
    description: "Cookies&Crabs — приключенческий платформер о герое, который отправляется спасать свою девушку из лап крабов. На пути тебя ждут множество уровней, опасные препятствия и неожиданные испытания. Используй интересные игровые механики, открывай всё новые места и преодолей трудности ради счастливого конца.",
    features: [
      "Много увлекательных уровней",
      "Прикольные игровые механики",
      "Трагичный сюжет и цель — спасти девушку",
      "Разнообразные препятствия"
    ]
  },
  {
    id: "korven-lask",
    title: "Korven lask",
    genre: "Action",
    cover: "assets/strike-and-shatter-cover.png",
    collectibleCards: [
      {
        rarity: "common",
        name: "Выживание",
        description: "Останься живым среди врагов и открой путь дальше.",
        cover: "assets/strike-and-shatter-first-blood.png"
      },
      {
        rarity: "rare",
        name: "Истребление",
        description: "Разберись с противниками и очисти очередную комнату.",
        cover: "assets/strike-and-shatter-kill-streak.png"
      },
      {
        rarity: "legendary",
        name: "Киллер",
        description: "Легендарное мастерство киллера на его опасной миссии.",
        cover: "assets/strike-and-shatter-genocide.png"
      }
    ],
    screenshots: [],
    short: "Жесткая экшен-игра, где киллер очищает офисные комнаты от опасных противников.",
    description: "Korven lask — игра про киллера, которому нужно очистить офис от врагов. Доступно более 10 видов предметов и оружия, разные противники и игровые механики, открывающиеся комнаты и более 5 концовок.",
    features: [
      "Более 10 предметов и видов оружия",
      "Разные противники и игровые механики",
      "Новые комнаты и секретные зоны",
      "Более 5 концовок"
    ]
  },
  {
    id: "sbk-2k26",
    title: "SBK-2K26",
    genre: "Arcade",
    cover: "assets/sbk-2k26-icon.jpeg",
    coverMode: "contain",
    collectibleCards: [
      { rarity: "common", name: "Настойчивость", description: "Настойчивость помогает снова и снова отрабатывать бросок до идеального результата.", cover: "assets/sbk-2k26-persistence.jpeg" },
      { rarity: "rare", name: "Усердие", description: "Усердие превращает ежедневные тренировки в уверенную игру.", cover: "assets/sbk-2k26-diligence.jpeg" },
      { rarity: "legendary", name: "Неудержимость", description: "Неудержимый игрок берёт мяч и меняет ход любого матча.", cover: "assets/sbk-2k26-dominance.jpeg" }
    ],
    screenshots: [],
    short: "Выбери любимого игрока СБК и становись лучше в 3D-баскетбольных тренировках.",
    description: "SBK-2K26 — баскетбольная 3D-игра, где нужно выбрать любимого игрока СБК и тренироваться бросать, изучать кроссоверы и становиться лучше с каждым матчем. В игре доступно 25 персонажей.",
    features: [
      "25 персонажей СБК",
      "Выбор любимого игрока",
      "Тренировка бросков и кроссоверов",
      "Прогресс и развитие баскетбольных навыков"
    ]
  }
];
