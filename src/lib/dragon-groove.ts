import type { Genre } from "./records";

export type CatalogSource = { label: string; url: string };
export type CuratedAlbum = {
  key: string;
  title: string;
  artist: string;
  year: number;
  genre: Genre;
  label: string;
  artworkUrl: string;
  editionNote: string;
  releaseNote?: string;
  catalogCheckedOn?: string;
  sources: CatalogSource[];
  tracks: { title: string; seconds: number | null }[];
};

export const DRAGON_GROOVE_STORE_ID = "tokyo~dragongroove";

// Catalog snapshot checked on 2026-11-04. IDs are stable independently of metadata edits.
export const DRAGON_GROOVE_ALBUMS: CuratedAlbum[] = [
  {
    key: "monica",
    title: "Monica",
    artist: "Jack Harlow",
    year: 2026,
    genre: "Soul & Funk",
    label: "Atlantic",
    artworkUrl: "/covers/dragongroove/monica.jpg",
    editionNote: "2026 album · 9 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/37106889-Jack-Harlow-2-Monica",
      },
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/monica/1878823462",
      },
    ],
    tracks: [
      {
        title: "Trade Places",
        seconds: 183,
      },
      {
        title: "Lonesome",
        seconds: 196,
      },
      {
        title: "Prague",
        seconds: 196,
      },
      {
        title: "My Winter",
        seconds: 196,
      },
      {
        title: "Move Along",
        seconds: 55,
      },
      {
        title: "All Of My Friends",
        seconds: 177,
      },
      {
        title: "Living Alone",
        seconds: 193,
      },
      {
        title: "Against The Grain",
        seconds: 193,
      },
      {
        title: "Say Hello",
        seconds: 298,
      },
    ],
  },
  {
    key: "kind-of-blue-legacy",
    title: "Kind Of Blue (Legacy Edition)",
    artist: "Miles Davis",
    year: 2009,
    genre: "Jazz",
    label: "Columbia / Legacy",
    artworkUrl: "/covers/dragongroove/kind-of-blue-legacy.jpg",
    editionNote:
      "2009 Legacy Edition · 21 tracks, including alternate takes and studio sequences. Original album: 1959.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/3335528-Miles-Davis-Kind-Of-Blue",
      },
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/kind-of-blue-legacy-edition/300865074",
      },
      {
        label: "Miles Davis — official",
        url: "https://www.milesdavis.com/albums/kind-of-blue-legacy-edition/",
      },
    ],
    tracks: [
      {
        title: "So What",
        seconds: 563,
      },
      {
        title: "Freddie Freeloader",
        seconds: 586,
      },
      {
        title: "Blue in Green",
        seconds: 338,
      },
      {
        title: "All Blues",
        seconds: 693,
      },
      {
        title: "Flamenco Sketches",
        seconds: 566,
      },
      {
        title: "Flamenco Sketches (Alternate Take)",
        seconds: 572,
      },
      {
        title: "Freddie Freeloader (Studio Sequence 1)",
        seconds: 52,
      },
      {
        title: "Freddie Freeloader (False Start)",
        seconds: 86,
      },
      {
        title: "Freddie Freeloader (Studio Sequence 2)",
        seconds: 89,
      },
      {
        title: "So What (Studio Sequence 1)",
        seconds: 114,
      },
      {
        title: "So What (Studio Sequence 2)",
        seconds: 12,
      },
      {
        title: "Blue in Green (Studio Sequence)",
        seconds: 117,
      },
      {
        title: "Flamenco Sketches (Studio Sequence 1)",
        seconds: 42,
      },
      {
        title: "Flamenco Sketches (Studio Sequence 2)",
        seconds: 70,
      },
      {
        title: "All Blues (Studio Sequence)",
        seconds: 19,
      },
      {
        title: "On Green Dolphin Street",
        seconds: 589,
      },
      {
        title: "Fran-Dance",
        seconds: 349,
      },
      {
        title: "Stella By Starlight",
        seconds: 285,
      },
      {
        title: "Love For Sale",
        seconds: 707,
      },
      {
        title: "Fran-Dance (alternate take)",
        seconds: 352,
      },
      {
        title: "So What (Live at Kurhaus, Den Haag, Holland - April 1960)",
        seconds: 1049,
      },
    ],
  },
  {
    key: "sweet-action-ii",
    title: "Sweet Action II",
    artist: "Jack Harlow",
    year: 2026,
    genre: "Hip-Hop",
    label: "Atlantic",
    artworkUrl: "/covers/dragongroove/sweet-action-ii.jpg",
    editionNote: "Announced EP · 7 songs. Pre-release metadata checked on November 4, 2026.",
    sources: [
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/sweet-action-ii/6829221591",
      },
    ],
    tracks: [
      {
        title: "SIGNORA",
        seconds: 120,
      },
      {
        title: "TOO SOON (feat. Babyface)",
        seconds: 142,
      },
      {
        title: "SHE GETS ME",
        seconds: 142,
      },
      {
        title: "610 MAGNOLIA",
        seconds: 95,
      },
      {
        title: "HOLD BACK",
        seconds: 140,
      },
      {
        title: "PRESSURE",
        seconds: 132,
      },
      {
        title: "MOVE ON",
        seconds: 147,
      },
    ],
    releaseNote: "Pre-release · Announced for November 6, 2026. Playback uses simulated audio.",
  },
  {
    key: "to-dry-a-tear",
    title: "To Dry a Tear",
    artist: "Khamari",
    year: 2025,
    genre: "R&B",
    label: "Encore Recordings",
    artworkUrl: "/covers/dragongroove/to-dry-a-tear.jpg",
    editionNote: "2025 album · 11 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/35269300-Khamari-To-Dry-A-Tear",
      },
    ],
    tracks: [
      {
        title: "I Love Lucy",
        seconds: 195,
      },
      {
        title: "He Said, She Said",
        seconds: 224,
      },
      {
        title: "Acres",
        seconds: 185,
      },
      {
        title: "Sycamore Tree",
        seconds: 215,
      },
      {
        title: "Lonely In The Jungle",
        seconds: 205,
      },
      {
        title: "Head In A Jar",
        seconds: 196,
      },
      {
        title: "Close",
        seconds: 142,
      },
      {
        title: "Lord, Forgive Me",
        seconds: 240,
      },
      {
        title: "It's A Mad World",
        seconds: 163,
      },
      {
        title: "Euphoria",
        seconds: 210,
      },
      {
        title: "Apollo Eighteen",
        seconds: 251,
      },
    ],
  },
  {
    key: "happier-than-ever",
    title: "Happier Than Ever",
    artist: "Billie Eilish",
    year: 2021,
    genre: "Pop",
    label: "Darkroom / Interscope Records",
    artworkUrl: "/covers/dragongroove/happier-than-ever.jpg",
    editionNote: "2021 album · 16 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/19676596-Billie-Eilish-Happier-Than-Ever",
      },
    ],
    tracks: [
      {
        title: "Getting Older",
        seconds: 244,
      },
      {
        title: "I Didn't Change My Number",
        seconds: 158,
      },
      {
        title: "Billie Bossa Nova",
        seconds: 196,
      },
      {
        title: "My Future",
        seconds: 210,
      },
      {
        title: "Oxytocin",
        seconds: 210,
      },
      {
        title: "Goldwing",
        seconds: 151,
      },
      {
        title: "Lost Cause",
        seconds: 212,
      },
      {
        title: "Halley's Comet",
        seconds: 234,
      },
      {
        title: "Not My Responsibility",
        seconds: 227,
      },
      {
        title: "Overheated",
        seconds: 214,
      },
      {
        title: "Everybody Dies",
        seconds: 206,
      },
      {
        title: "Your Power",
        seconds: 245,
      },
      {
        title: "NDA",
        seconds: 195,
      },
      {
        title: "Therefore I Am",
        seconds: 173,
      },
      {
        title: "Happier Than Ever",
        seconds: 298,
      },
      {
        title: "Male Fantasy",
        seconds: 194,
      },
    ],
  },
  {
    key: "circles-deluxe",
    title: "Circles (Deluxe)",
    artist: "Mac Miller",
    year: 2020,
    genre: "Hip-Hop",
    label: "Warner Records / REMember Music",
    artworkUrl: "/covers/dragongroove/circles-deluxe.jpg",
    editionNote: "2020 Deluxe Edition · includes Right and Floating.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/14876569-Mac-Miller-Circles",
      },
    ],
    tracks: [
      {
        title: "Circles",
        seconds: 170,
      },
      {
        title: "Complicated",
        seconds: 232,
      },
      {
        title: "Blue World",
        seconds: 209,
      },
      {
        title: "Good News",
        seconds: 342,
      },
      {
        title: "I Can See",
        seconds: 220,
      },
      {
        title: "Everybody",
        seconds: 256,
      },
      {
        title: "Woods",
        seconds: 286,
      },
      {
        title: "Hand Me Downs",
        seconds: 298,
      },
      {
        title: "That's On Me",
        seconds: 217,
      },
      {
        title: "Hands",
        seconds: 199,
      },
      {
        title: "Surf",
        seconds: 330,
      },
      {
        title: "Once A Day",
        seconds: 160,
      },
      {
        title: "Right",
        seconds: 287,
      },
      {
        title: "Floating",
        seconds: 254,
      },
    ],
  },
  {
    key: "tony-bennett-bill-evans-expanded",
    title: "The Tony Bennett / Bill Evans Album (Expanded Edition)",
    artist: "Tony Bennett / Bill Evans",
    year: 2006,
    genre: "Jazz",
    label: "Fantasy",
    artworkUrl: "/covers/dragongroove/tony-bennett-bill-evans-expanded.jpg",
    editionNote:
      "2006 Expanded Edition · 14 tracks, including five alternate takes. Original album: 1975.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/6607164-Tony-Bennett-Bill-Evans-The-Tony-Bennett-Bill-Evans-Album",
      },
      {
        label: "Concord — official",
        url: "https://concord.com/concord-albums/the-tony-bennett-bill-evans-album-expanded-edition/",
      },
    ],
    tracks: [
      {
        title: "Young And Foolish",
        seconds: 230,
      },
      {
        title: "The Touch Of Your Lips",
        seconds: 234,
      },
      {
        title: "Some Other Time",
        seconds: 280,
      },
      {
        title: "When In Rome",
        seconds: 173,
      },
      {
        title: "We'll Be Together Again",
        seconds: 276,
      },
      {
        title: "My Foolish Heart",
        seconds: 287,
      },
      {
        title: "Waltz For Debby",
        seconds: 260,
      },
      {
        title: "But Beautiful",
        seconds: 214,
      },
      {
        title: "Days Of Wine And Roses",
        seconds: 140,
      },
      {
        title: "Young And Foolish (Take 4)",
        seconds: 285,
      },
      {
        title: "The Touch Of Your Lips (Take 1)",
        seconds: 174,
      },
      {
        title: "Some Other Time (Take 7)",
        seconds: 296,
      },
      {
        title: "When In Rome (Take 11)",
        seconds: 177,
      },
      {
        title: "Waltz For Debby (Take 8)",
        seconds: 228,
      },
    ],
  },
  {
    key: "blade-runner",
    title: "Blade Runner (Music From The Original Soundtrack)",
    artist: "Vangelis",
    year: 1994,
    genre: "Electronic",
    label: "EastWest",
    artworkUrl: "/covers/dragongroove/blade-runner.jpg",
    editionNote: "1994 album · 12 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/1306664-Vangelis-Blade-Runner",
      },
    ],
    tracks: [
      {
        title: "Main Titles",
        seconds: 222,
      },
      {
        title: "Blush Response",
        seconds: 347,
      },
      {
        title: "Wait For Me",
        seconds: 327,
      },
      {
        title: "Rachel's Song",
        seconds: 286,
      },
      {
        title: "Love Theme",
        seconds: 296,
      },
      {
        title: "One More Kiss, Dear",
        seconds: 238,
      },
      {
        title: "Blade Runner Blues",
        seconds: 533,
      },
      {
        title: "Memories Of Green",
        seconds: 305,
      },
      {
        title: "Tales Of The Future",
        seconds: 286,
      },
      {
        title: "Damask Rose",
        seconds: 152,
      },
      {
        title: "Blade Runner (End Titles)",
        seconds: 280,
      },
      {
        title: "Tears In Rain",
        seconds: 180,
      },
    ],
  },
  {
    key: "blonde",
    title: "Blonde",
    artist: "Frank Ocean",
    year: 2016,
    genre: "R&B",
    label: "Boys Don't Cry",
    artworkUrl: "/covers/dragongroove/blonde.jpg",
    editionNote: "2016 album · 17 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/8932514-Frank-Ocean-Blonde",
      },
    ],
    tracks: [
      {
        title: "Nikes",
        seconds: 314,
      },
      {
        title: "Ivy",
        seconds: 249,
      },
      {
        title: "Pink + White",
        seconds: 184,
      },
      {
        title: "Be Yourself",
        seconds: 86,
      },
      {
        title: "Solo",
        seconds: 257,
      },
      {
        title: "Skyline To",
        seconds: 184,
      },
      {
        title: "Self Control",
        seconds: 249,
      },
      {
        title: "Good Guy",
        seconds: 66,
      },
      {
        title: "Nights",
        seconds: 307,
      },
      {
        title: "Solo (Reprise)",
        seconds: 78,
      },
      {
        title: "Pretty Sweet",
        seconds: 158,
      },
      {
        title: "Facebook Story",
        seconds: 68,
      },
      {
        title: "Close To You",
        seconds: 85,
      },
      {
        title: "White Ferrari",
        seconds: 248,
      },
      {
        title: "Seigfried",
        seconds: 334,
      },
      {
        title: "Godspeed",
        seconds: 177,
      },
      {
        title: "Futura Free",
        seconds: 564,
      },
    ],
  },
  {
    key: "love-for-sale-deluxe",
    title: "Love For Sale (Deluxe)",
    artist: "Tony Bennett & Lady Gaga",
    year: 2021,
    genre: "Jazz",
    label: "Columbia",
    artworkUrl: "/covers/dragongroove/love-for-sale-deluxe.jpg",
    editionNote:
      "2021 Deluxe Edition · 12 tracks, including Just One Of Those Things and You’re The Top.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/30636619-Tony-Bennett-Lady-Gaga-Love-For-Sale",
      },
      {
        label: "Discogs — timings",
        url: "https://www.discogs.com/release/20543245-Tony-Bennett-トニーベネット-Lady-Gaga-レディーガガ-Love-For-Sale-ラヴフォーセー",
      },
    ],
    tracks: [
      {
        title: "It's De-Lovely",
        seconds: 173,
      },
      {
        title: "Night And Day",
        seconds: 222,
      },
      {
        title: "Love For Sale",
        seconds: 220,
      },
      {
        title: "Do I Love You",
        seconds: 288,
      },
      {
        title: "I've Got You Under My Skin",
        seconds: 185,
      },
      {
        title: "I Concentrate On You",
        seconds: 236,
      },
      {
        title: "I Get A Kick Out Of You",
        seconds: 213,
      },
      {
        title: "So In Love",
        seconds: 271,
      },
      {
        title: "Let's Do It",
        seconds: 216,
      },
      {
        title: "Dream Dancing",
        seconds: 256,
      },
      {
        title: "Just One Of Those Things",
        seconds: 179,
      },
      {
        title: "You're The Top",
        seconds: 169,
      },
    ],
  },
  {
    key: "modal-soul",
    title: "Modal Soul",
    artist: "Nujabes",
    year: 2005,
    genre: "Hip-Hop",
    label: "Libyus Music",
    artworkUrl: "/covers/dragongroove/modal-soul.jpg",
    editionNote: "2005 album · 14 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/2636996-Nujabes-Modal-Soul",
      },
    ],
    tracks: [
      {
        title: "Feather",
        seconds: 175,
      },
      {
        title: "Ordinary Joe",
        seconds: 307,
      },
      {
        title: "Reflection Eternal",
        seconds: 257,
      },
      {
        title: "Luv (sic.) Pt3",
        seconds: 336,
      },
      {
        title: "Music Is Mine",
        seconds: 260,
      },
      {
        title: "Eclipse",
        seconds: 214,
      },
      {
        title: "The Sign",
        seconds: 289,
      },
      {
        title: "Thank You",
        seconds: 249,
      },
      {
        title: "World's End Rhapsody",
        seconds: 341,
      },
      {
        title: "Modal Soul",
        seconds: 281,
      },
      {
        title: "Flowers",
        seconds: 239,
      },
      {
        title: "Sea Of Cloud",
        seconds: 181,
      },
      {
        title: "Light On The Land",
        seconds: 235,
      },
      {
        title: "Horizon",
        seconds: 440,
      },
    ],
  },
  {
    key: "norman-fucking-rockwell",
    title: "Norman Fucking Rockwell!",
    artist: "Lana Del Rey",
    year: 2019,
    genre: "Rock",
    label: "Polydor / Interscope Records",
    artworkUrl: "/covers/dragongroove/norman-fucking-rockwell.jpg",
    editionNote: "2019 album · 14 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/14102789-Lana-Del-Rey-Norman-Fucking-Rockwell",
      },
    ],
    tracks: [
      {
        title: "Norman Fucking Rockwell",
        seconds: 249,
      },
      {
        title: "Mariners Apartment Complex",
        seconds: 247,
      },
      {
        title: "Venice Bitch",
        seconds: 577,
      },
      {
        title: "Fuck It I Love You",
        seconds: 218,
      },
      {
        title: "Doin' Time",
        seconds: 202,
      },
      {
        title: "Love Song",
        seconds: 229,
      },
      {
        title: "Cinnamon Girl",
        seconds: 301,
      },
      {
        title: "How To Disappear",
        seconds: 228,
      },
      {
        title: "California",
        seconds: 306,
      },
      {
        title: "The Next Best American Record",
        seconds: 349,
      },
      {
        title: "The Greatest",
        seconds: 300,
      },
      {
        title: "Bartender",
        seconds: 263,
      },
      {
        title: "Happiness Is A Butterfly",
        seconds: 272,
      },
      {
        title: "Hope Is A Dangerous Thing For A Woman Like Me To Have - But I Have It",
        seconds: 358,
      },
    ],
  },
  {
    key: "love-love-love",
    title: "愛愛愛",
    artist: "Khalil Fong",
    year: 2006,
    genre: "R&B",
    label: "WEA",
    artworkUrl: "/covers/dragongroove/love-love-love.jpg",
    editionNote: "2006 CD edition · 13 tracks, including bonus recordings.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/3172029-方大同-愛愛愛-This-Love",
      },
    ],
    tracks: [
      {
        title: "愛愛愛",
        seconds: 210,
      },
      {
        title: "蘇麗珍",
        seconds: 217,
      },
      {
        title: "歌手與模特兒",
        seconds: 221,
      },
      {
        title: "唉!",
        seconds: 220,
      },
      {
        title: "四人遊",
        seconds: 228,
      },
      {
        title: "手拖手",
        seconds: 163,
      },
      {
        title: "偷笑",
        seconds: 227,
      },
      {
        title: "Goodbye Melody Rose",
        seconds: 187,
      },
      {
        title: "詩人的情人",
        seconds: 231,
      },
      {
        title: "拖男帶女",
        seconds: 294,
      },
      {
        title: "Love Outrolude",
        seconds: 92,
      },
      {
        title: "If You Leave Me Now",
        seconds: 223,
      },
      {
        title: "春風吹之吹吹風Mix",
        seconds: 204,
      },
    ],
  },
  {
    key: "city-pop-rendez-vous",
    title: "City Pop Rendez-Vous",
    artist: "Airi",
    year: 2023,
    genre: "City Pop",
    label: "Claudia",
    artworkUrl: "/covers/dragongroove/city-pop-rendez-vous.jpg",
    editionNote:
      "2023 digital edition · 12 tracks, including Midnight Love Call and Suro na Bugi ni Shite Kure.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/33564201-Airi-City-Pop-Rendez-Vous",
      },
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/city-pop-rendez-vous/1692504004",
      },
    ],
    tracks: [
      {
        title: "Jazz Singer (feat. 曽根 麻央)",
        seconds: 299,
      },
      {
        title: "River Side Hotel",
        seconds: 252,
      },
      {
        title: "Sky Restaurant",
        seconds: 195,
      },
      {
        title: "Amakukikennakaori",
        seconds: 232,
      },
      {
        title: "Midnight Pretenders",
        seconds: 327,
      },
      {
        title: "My Pure Lady",
        seconds: 218,
      },
      {
        title: "Gaulois wo Sutta Koto ga Arukai",
        seconds: 287,
      },
      {
        title: "Saravah!",
        seconds: 223,
      },
      {
        title: "Wine Red no KOKORO (feat. Marcelo Kimura)",
        seconds: 291,
      },
      {
        title: "Tokai",
        seconds: 260,
      },
      {
        title: "Midnight Love Call",
        seconds: 258,
      },
      {
        title: "Suro na Bugi ni Shite Kure",
        seconds: 219,
      },
    ],
  },
  {
    key: "yesterdays-gone",
    title: "Yesterday's Gone",
    artist: "Loyle Carner",
    year: 2017,
    genre: "Hip-Hop",
    label: "AMF Records",
    artworkUrl: "/covers/dragongroove/yesterdays-gone.jpg",
    editionNote: "2017 album · 15 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/9746766-Loyle-Carner-Yesterdays-Gone",
      },
    ],
    tracks: [
      {
        title: "The Isle Of Arran",
        seconds: 214,
      },
      {
        title: "Mean It In The Morning",
        seconds: 159,
      },
      {
        title: "+44",
        seconds: 159,
      },
      {
        title: "Damselfly",
        seconds: 172,
      },
      {
        title: "Aint Nothing Changed",
        seconds: 194,
      },
      {
        title: "Swear",
        seconds: 34,
      },
      {
        title: "Florence",
        seconds: 184,
      },
      {
        title: "The Seamstress (Tooting Masala)",
        seconds: 151,
      },
      {
        title: "Stars & Shards",
        seconds: 187,
      },
      {
        title: "No Worries",
        seconds: 270,
      },
      {
        title: "Rebel 101",
        seconds: 28,
      },
      {
        title: "No CD",
        seconds: 257,
      },
      {
        title: "Mrs C",
        seconds: 202,
      },
      {
        title: "Sun Of Jean",
        seconds: 314,
      },
      {
        title: "Yesterday's Gone (Secret Track)",
        seconds: null,
      },
    ],
  },
  {
    key: "orange-moon",
    title: "橙月",
    artist: "Khalil Fong",
    year: 2008,
    genre: "R&B",
    label: "Warner Music Hong Kong",
    artworkUrl: "/covers/dragongroove/orange-moon.jpg",
    editionNote:
      "2008 digital edition · 12 tracks, with 為妳寫的歌 and Orange Moon listed separately.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/33368045-方大同-橙月-Orange-Moon",
      },
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/%E6%A9%99%E6%9C%88/313404785",
      },
    ],
    tracks: [
      {
        title: "Singalongsong",
        seconds: 199,
      },
      {
        title: "小小蟲",
        seconds: 240,
      },
      {
        title: "1234567",
        seconds: 226,
      },
      {
        title: "黑白",
        seconds: 232,
      },
      {
        title: "如果愛",
        seconds: 249,
      },
      {
        title: "黑洞裡",
        seconds: 214,
      },
      {
        title: "三人遊",
        seconds: 237,
      },
      {
        title: "每個人都會 (Song for Cartier [Love Project])",
        seconds: 178,
      },
      {
        title: "100種表情",
        seconds: 223,
      },
      {
        title: "愛我吧",
        seconds: 287,
      },
      {
        title: "為妳寫的歌",
        seconds: 197,
      },
      {
        title: "Orange Moon",
        seconds: 336,
      },
    ],
  },
  {
    key: "spiritual-state",
    title: "Spiritual State",
    artist: "Nujabes",
    year: 2011,
    genre: "Hip-Hop",
    label: "Hyde Out Productions",
    artworkUrl: "/covers/dragongroove/spiritual-state.jpg",
    editionNote: "2011 album · 14 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/3157115-Nujabes-Spiritual-State",
      },
      {
        label: "Apple Music",
        url: "https://music.apple.com/us/album/spiritual-state/1078912616",
      },
    ],
    tracks: [
      {
        title: "Spiritual State (feat. Uyama Hiroto)",
        seconds: 392,
      },
      {
        title: "Sky is Tumbling (feat. Cise Star)",
        seconds: 269,
      },
      {
        title: "Gone Are the Days (feat. Uyama Hiroto)",
        seconds: 362,
      },
      {
        title: "Spiral",
        seconds: 221,
      },
      {
        title: "City Lights (feat. Pase Rock & Substantial)",
        seconds: 194,
      },
      {
        title: "Color of Autumn",
        seconds: 104,
      },
      {
        title: "Dawn on the Side",
        seconds: 315,
      },
      {
        title: "Yes (feat. Pase Rock)",
        seconds: 471,
      },
      {
        title: "Rainyway Back Home",
        seconds: 156,
      },
      {
        title: "Far Fowls",
        seconds: 265,
      },
      {
        title: "Fellows",
        seconds: 124,
      },
      {
        title: "Waiting for the Clouds (feat. Substantial)",
        seconds: 232,
      },
      {
        title: "Prayer",
        seconds: 209,
      },
      {
        title: "Island (feat. Uyama Hiroto & haruka nakamura)",
        seconds: 307,
      },
    ],
  },
  {
    key: "idealism",
    title: "idealism",
    artist: "Colde",
    year: 2021,
    genre: "R&B",
    label: "Wavy",
    artworkUrl: "/covers/dragongroove/idealism.jpg",
    editionNote: "2021 album · 7 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/22297867-Colde-idealism",
      },
    ],
    tracks: [
      {
        title: "라이터 Lighter",
        seconds: null,
      },
      {
        title: "울프 Wolf",
        seconds: null,
      },
      {
        title: "미술관에서 The Museum",
        seconds: null,
      },
      {
        title: "꿈 Dream",
        seconds: null,
      },
      {
        title: "터널 Tunnel",
        seconds: null,
      },
      {
        title: "아무도 모르는 노래 A Song Nobody Knows",
        seconds: null,
      },
      {
        title: "블루캔들 Blue Candle",
        seconds: null,
      },
    ],
  },
  {
    key: "straight-ahead",
    title: "Straight Ahead",
    artist: "TAKAO UEMATSU",
    year: 1977,
    genre: "Jazz",
    label: "Trio Records",
    artworkUrl: "/covers/dragongroove/straight-ahead.jpg",
    editionNote: "1977 album · 6 tracks.",
    sources: [
      {
        label: "Discogs",
        url: "https://www.discogs.com/release/14354972-Takao-Uematsu-Straight-Ahead-",
      },
    ],
    tracks: [
      {
        title: "White Fire",
        seconds: 468,
      },
      {
        title: "Mysterious Jump",
        seconds: 509,
      },
      {
        title: "Fancy Free",
        seconds: 153,
      },
      {
        title: "Afro Blue",
        seconds: 313,
      },
      {
        title: "Invitation",
        seconds: 245,
      },
      {
        title: "Samba To Kiki",
        seconds: 547,
      },
    ],
  },
  {
    key: "greatest-heat",
    title: "大熱",
    artist: "張國榮",
    year: 2000,
    genre: "Rock",
    label: "Universal Music / 環球唱片",
    artworkUrl: "/covers/dragongroove/greatest-heat.jpg",
    editionNote: "2000 album · 12 tracks.",
    catalogCheckedOn: "2026-12-12",
    sources: [
      { label: "Apple Music", url: "https://music.apple.com/hk/album/大熱/1442710983" },
      {
        label: "MusicBrainz",
        url: "https://musicbrainz.org/release/39ac32a0-a6ec-4782-b846-3020477bc53e",
      },
    ],
    tracks: [
      { title: "我", seconds: 221 },
      { title: "大熱", seconds: 218 },
      { title: "侯斯頓之戀", seconds: 255 },
      { title: "身邊有人", seconds: 249 },
      { title: "奇蹟", seconds: 289 },
      { title: "Don't Lie To Me", seconds: 259 },
      { title: "午後紅茶", seconds: 313 },
      { title: "沒有愛", seconds: 251 },
      { title: "願你決定", seconds: 239 },
      { title: "沒有煙總有花", seconds: 233 },
      { title: "發燒 (國語)", seconds: 217 },
      { title: "我 (國語)", seconds: 222 },
    ],
  },
];
