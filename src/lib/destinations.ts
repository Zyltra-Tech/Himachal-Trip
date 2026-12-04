export interface HimachalDestination {
  slug: string;
  name: string;
  region: string;
  elevation: string;
  winterTemp: string;
  latitude: number;
  longitude: number;
  tagline: string;
  description: string;
  packingFocus: string;
  image: string;
}

export const HIMACHAL_DESTINATIONS: HimachalDestination[] = [
  {
    slug: "manali",
    name: "Manali",
    region: "Kullu Valley",
    elevation: "2,050 m",
    winterTemp: "-2°C to 8°C",
    latitude: 32.2432,
    longitude: 77.1892,
    tagline: "Snow-draped cedar trails & alpine basecamp",
    description:
      "The lively gateway to our Himalayan expedition, surrounded by snow-dusted deodar forests, Old Manali wooden cafes, and crisp mountain air.",
    packingFocus: "Waterproof boots, fleece layers & insulated daypack",
    image: "/images/destinations/manali.jpg",
  },
  {
    slug: "sissu",
    name: "Sissu",
    region: "Lahaul Valley",
    elevation: "3,120 m",
    winterTemp: "-10°C to 2°C",
    latitude: 32.4802,
    longitude: 77.1244,
    tagline: "Frozen waterfalls beyond Atal Tunnel",
    description:
      "A dramatic amphitheater of towering white peaks, frozen Sissu Falls, and the sparkling Chandra River across the Pir Panjal range.",
    packingFocus: "Heavy down jacket, thermal base layers & UV400 sunglasses",
    image: "/images/destinations/sissu.jpg",
  },
  {
    slug: "jispa",
    name: "Jispa",
    region: "Bhaga River Valley",
    elevation: "3,200 m",
    winterTemp: "-14°C to 0°C",
    latitude: 32.639,
    longitude: 77.1852,
    tagline: "High-altitude serenity beneath jagged peaks",
    description:
      "A quiet Himalayan hamlet along the icy Bhaga River with crisp blue skies, fluttering prayer flags, and sweeping glacier views.",
    packingFocus: "Sub-zero gloves, woollen socks, lip balm & thermos",
    image: "/images/destinations/jispa.jpg",
  },
  {
    slug: "sethan",
    name: "Sethan",
    region: "Hamta Ridge",
    elevation: "2,700 m",
    winterTemp: "-8°C to 4°C",
    latitude: 32.227,
    longitude: 77.2225,
    tagline: "Deep powder snow & stargazing ridge",
    description:
      "A secluded Buddhist village above Manali renowned for untouched powder snowfields, snow-laden pines, and glowing igloo nights.",
    packingFocus: "Snow gaiters, extra woollen socks, headlamp & power bank",
    image: "/images/destinations/sethan.jpg",
  },
  {
    slug: "kasol",
    name: "Kasol",
    region: "Parvati Valley",
    elevation: "1,580 m",
    winterTemp: "1°C to 12°C",
    latitude: 32.01,
    longitude: 77.315,
    tagline: "Emerald riverbanks & misty pine valleys",
    description:
      "Where the rushing Parvati River winds past snow-tipped boulders, cozy riverside stays, and fragrant cedar forests.",
    packingFocus: "Warm muffler, cozy sweater & comfortable trail shoes",
    image: "/images/destinations/kasol.jpg",
  },
];
