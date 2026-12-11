export type PlaceRegionId = "jibhi" | "shoja" | "tirthan" | "manali";

export type PlaceCategory =
  | "Nature"
  | "Waterfall"
  | "Fort & Hike"
  | "Café & Food"
  | "Heritage"
  | "Village";

export interface PlaceToVisit {
  id: string;
  regionId: PlaceRegionId;
  regionName: string;
  orderInRegion: number;
  name: string;
  category: PlaceCategory;
  locationUrl: string | null;
  mapsFallbackUrl: string;
  highlights: string[];
}

export const PLACE_REGIONS: Array<{
  id: PlaceRegionId;
  name: string;
  subtitle: string;
}> = [
  { id: "jibhi", name: "Jibhi", subtitle: "Pine valleys, forts & riverside cafés" },
  { id: "shoja", name: "Shoja", subtitle: "Art cafés & misty forest cascades" },
  {
    id: "tirthan",
    name: "Tirthan Valley",
    subtitle: "Hidden trails & traditional Himachali hamlets",
  },
  {
    id: "manali",
    name: "Manali",
    subtitle: "Iconic temples, palaces & cozy cafés",
  },
];

export const PLACES_TO_VISIT: PlaceToVisit[] = [
  // Jibhi
  {
    id: "jibhi-mini-thailand",
    regionId: "jibhi",
    regionName: "Jibhi",
    orderInRegion: 1,
    name: "Mini Thailand",
    category: "Nature",
    locationUrl: "https://share.google/otoqpUTJBQFcvMPO1",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Mini+Thailand+Jibhi+Himachal+Pradesh",
    highlights: ["Crystal-clear emerald river pool tucked inside forest rocks"],
  },
  {
    id: "jibhi-raghupur-fort",
    regionId: "jibhi",
    regionName: "Jibhi",
    orderInRegion: 2,
    name: "Raghupur Fort",
    category: "Fort & Hike",
    locationUrl: "https://share.google/RvdMpRE7qiUfkht0D",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Raghupur+Fort+Jibhi+Himachal+Pradesh",
    highlights: ["360° panoramic mountain view", "Big crystal-clear high-altitude pond"],
  },
  {
    id: "jibhi-waterfall",
    regionId: "jibhi",
    regionName: "Jibhi",
    orderInRegion: 3,
    name: "Jibhi Water Fall",
    category: "Waterfall",
    locationUrl: "https://share.google/waoHEvSdNPEmGtY0V",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Jibhi+Waterfall+Himachal+Pradesh",
    highlights: ["Wooden bridges & lush forest waterfall walk"],
  },
  {
    id: "jibhi-river-run-cafe",
    regionId: "jibhi",
    regionName: "Jibhi",
    orderInRegion: 4,
    name: "River Run Café",
    category: "Café & Food",
    locationUrl: "https://share.google/EOsDdXBH60eCN9wXc",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=River+Run+Cafe+Jibhi+Himachal+Pradesh",
    highlights: ["Riverside seating right beside rushing mountain boulders"],
  },

  // Shoja
  {
    id: "shoja-jaanis-art-cafe",
    regionId: "shoja",
    regionName: "Shoja",
    orderInRegion: 1,
    name: "Jaani's Art Café & Stay",
    category: "Café & Food",
    locationUrl: "https://share.google/ijokvHXrtZ6tyGZEZ",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Jaani's+Art+Cafe+Shoja+Himachal+Pradesh",
    highlights: ["Art therapy sessions & valley-view terrace dining"],
  },
  {
    id: "shoja-waterfall",
    regionId: "shoja",
    regionName: "Shoja",
    orderInRegion: 2,
    name: "Shoja Waterfall",
    category: "Waterfall",
    locationUrl: "https://share.google/mSLpJDOnHn0fhvE9C",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Shoja+Waterfall+Himachal+Pradesh",
    highlights: ["Serene misty forest cascade surrounded by tall deodars"],
  },

  // Tirthan Valley
  {
    id: "tirthan-chhoie-waterfall",
    regionId: "tirthan",
    regionName: "Tirthan Valley",
    orderInRegion: 1,
    name: "Chhoie Waterfall",
    category: "Waterfall",
    locationUrl: "https://share.google/WFE5XQiFw47Dvdzx1",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Chhoie+Waterfall+Tirthan+Valley+Himachal+Pradesh",
    highlights: ["Short scenic hike through beautiful mountain trails"],
  },
  {
    id: "tirthan-sarchi-village",
    regionId: "tirthan",
    regionName: "Tirthan Valley",
    orderInRegion: 2,
    name: "Sarchi Village",
    category: "Village",
    locationUrl: null,
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Sarchi+Village+Tirthan+Valley+Himachal+Pradesh",
    highlights: ["Traditional wooden Himachali village perched above Tirthan meadows"],
  },

  // Manali
  {
    id: "manali-cafe-evergreen",
    regionId: "manali",
    regionName: "Manali",
    orderInRegion: 1,
    name: "Café Evergreen",
    category: "Café & Food",
    locationUrl: "https://share.google/7fL6MvNveHrD457up",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Cafe+Evergreen+Manali+Himachal+Pradesh",
    highlights: ["Cozy snow-lined street café for hot drinks & comfort food"],
  },
  {
    id: "manali-naggar-palace",
    regionId: "manali",
    regionName: "Manali",
    orderInRegion: 2,
    name: "Naggar Palace",
    category: "Heritage",
    locationUrl: "https://share.google/iOz114T6k6vGjDlEs",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Naggar+Castle+Palace+Manali+Himachal+Pradesh",
    highlights: ["Historic wood-and-stone Kath-Kuni palace overlooking Kullu valley"],
  },
  {
    id: "manali-hadimba-temple",
    regionId: "manali",
    regionName: "Manali",
    orderInRegion: 3,
    name: "Hadimba Devi Temple",
    category: "Heritage",
    locationUrl: "https://share.google/unfE2ycywRfYmrCXg",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Hadimba+Devi+Temple+Manali+Himachal+Pradesh",
    highlights: ["Iconic pagoda-style cedar forest shrine in winter snow"],
  },
  {
    id: "manali-dylans-coffee-house",
    regionId: "manali",
    regionName: "Manali",
    orderInRegion: 4,
    name: "Dylan's Coffee House",
    category: "Café & Food",
    locationUrl: "https://share.google/V8hhDVo0RQZiWUQWB",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=Dylan's+Toasted+and+Roasted+Coffee+House+Old+Manali",
    highlights: ["Toasted & roasted Old Manali café famous for coffee & cookies"],
  },
  {
    id: "manali-the-corner-house",
    regionId: "manali",
    regionName: "Manali",
    orderInRegion: 5,
    name: "The Corner House",
    category: "Café & Food",
    locationUrl: "https://share.google/auOLANAh7jRWqJZg6",
    mapsFallbackUrl:
      "https://www.google.com/maps/search/?api=1&query=The+Corner+House+Mall+Road+Manali",
    highlights: ["Popular Mall Road restaurant stop in Manali"],
  },
];
