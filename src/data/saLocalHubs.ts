export type SaProvince =
  | 'Gauteng'
  | 'Western Cape'
  | 'KwaZulu-Natal'
  | 'Eastern Cape'
  | 'Free State'
  | 'Limpopo'
  | 'Mpumalanga'
  | 'North West'
  | 'Northern Cape';

export type SaHubKind = 'city' | 'township';

export interface SaThrivingBusiness {
  sector: string;
  examples: string;
  whyItThrives: string;
}

export interface SaGrowthOpportunity {
  title: string;
  demandDriver: string;
  entryPath: string;
}

export interface SaLocalHub {
  id: string;
  name: string;
  kind: SaHubKind;
  province: SaProvince;
  municipality: string;
  lat: number;
  lon: number;
  corridor: string;
  briefingFocus: string[];
  thrivingBusinesses: SaThrivingBusiness[];
  growthOpportunities: SaGrowthOpportunity[];
}

export const SA_PROVINCES: SaProvince[] = [
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

export const SA_LOCAL_HUBS: SaLocalHub[] = [
  // ================= GAUTENG =================
  {
    id: 'za_jhb_city',
    name: 'Johannesburg',
    kind: 'city',
    province: 'Gauteng',
    municipality: 'City of Johannesburg',
    lat: -26.2041,
    lon: 28.0473,
    corridor: 'Central Gauteng Financial, Logistics & Inner-City Trade Hub',
    briefingFocus: [
      'Commuter rail, BRT (Rea Vaya), and M1/N1/N3 freight corridors drive peak morning and late-afternoon retail turnover.',
      'Commercial power and water backup readiness remains essential for hospitality, clinics, and cold-storage operators.',
      'Cross-border wholesale trade in inner-city corridors links directly to SADC buyers.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Financial, Legal & B2B Services',
        examples: 'Independent accounting, compliance, fintech, and SME advisory practices',
        whyItThrives: 'Concentration of corporate headquarters, JSE ecosystem, and regional SADC firms.',
      },
      {
        sector: 'Cross-Border & Wholesale FMCG',
        examples: 'Bulk cash-and-carry depots, textiles, hardware, and packaging wholesalers',
        whyItThrives: 'Central rail/road distribution into townships and neighbouring SADC countries.',
      },
      {
        sector: 'Solar, Inverter & Water-Resilience Services',
        examples: 'Commercial hybrid solar installations, borehole filtration, and maintenance contracts',
        whyItThrives: 'Continuous demand from offices, body corporates, and light manufacturing.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Last-mile township restocking & B2B cold-chain links',
        demandDriver: 'High transport costs between central wholesalers and township traders.',
        entryPath: 'Consolidated multi-drop refrigerated vans serving independent grocers and butcheries.',
      },
      {
        title: 'Inner-city adaptive building retrofits & student housing',
        demandDriver: 'Persistent demand for safe, metered accommodation near universities and transit.',
        entryPath: 'Partnering on modular solar, prepaid utilities, and facility management.',
      },
    ],
  },
  {
    id: 'za_soweto',
    name: 'Soweto',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Johannesburg',
    lat: -26.2485,
    lon: 27.854,
    corridor: 'Greater Soweto Consumer, Heritage & Retail Belt (Vilakazi / Maponya / Jabulani)',
    briefingFocus: [
      'Morning and evening commuter peaks around Bara, Nancefield, and Rea Vaya corridors shape food and transport trade.',
      'Weekend cultural and domestic tourism drives strong restaurant, events, and car-wash footfall.',
      'High household density creates steady demand for local repair, childcare, and convenience retail.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Hospitality, Shisa Nyama & Heritage Tourism',
        examples: 'Vilakazi Street restaurants, guesthouses, craft breweries, and guided tours',
        whyItThrives: 'Strong local weekend spending combined with steady domestic and international visitors.',
      },
      {
        sector: 'Independent Grocery, Butcheries & Bakeries',
        examples: 'High-volume kota outlets, township bakeries, and multi-line spaza wholesalers',
        whyItThrives: 'Daily walk-in foot traffic and loyalty to fresh, affordable neighbourhood meals.',
      },
      {
        sector: 'Automotive Care, Panelbeating & Tyre Bays',
        examples: 'Diagnostics, fleet maintenance for minibus taxis/e-hailing, and detailing',
        whyItThrives: 'Large commuter vehicle and e-hailing fleet requiring fast turnaround.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Shared cloud kitchens & hyperlocal WhatsApp delivery',
        demandDriver: 'Busy commuters ordering dinner and groceries without paying CBD delivery markups.',
        entryPath: 'Micro-hub kitchens near Jabulani/Dobsonville paired with scooter or bicycle riders.',
      },
      {
        title: 'Township laundromats & solar-powered cold storage',
        demandDriver: 'Water/power interruptions raising spoilage for food vendors and households.',
        entryPath: 'Pay-per-crate cold rooms and metered water-efficient laundry pods at taxi ranks.',
      },
    ],
  },
  {
    id: 'za_alexandra',
    name: 'Alexandra',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Johannesburg',
    lat: -26.1033,
    lon: 28.0989,
    corridor: 'Alexandra–Sandton–Marlboro Commuter & Industrial Interface',
    briefingFocus: [
      'Direct proximity to Sandton and Marlboro industrial parks creates intense daily worker commute flows.',
      'High population density supports compact convenience retail, parcel lockers, and fast repairs.',
      'Marlboro Gautrain and M1/N3 ramps make rapid courier staging viable.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Commuter Food & Morning Catering',
        examples: 'Early-morning breakfast stalls, packed-lunch kitchens, and taxi-rank vendors',
        whyItThrives: 'Tens of thousands of Sandton/Wynberg workers departing before 07:00.',
      },
      {
        sector: 'Building Hardware, Welding & Micro-Manufacturing',
        examples: 'Burglar bars, aluminium frames, plumbing supplies, and room-partition materials',
        whyItThrives: 'Constant residential upgrades and backyard room construction.',
      },
      {
        sector: 'Device Repair, Hair/Beauty & Tailoring',
        examples: 'Phone screen/battery repair kiosks, salons, and workwear alterations',
        whyItThrives: 'Low startup footprint with immediate daily cashflow along Pan Africa Mall corridor.',
      },
    ],
    growthOpportunities: [
      {
        title: 'B2B corporate cleaning, laundry & uniform services into Sandton',
        demandDriver: 'Sandton offices, hotels, and clinics sit 10 minutes away.',
        entryPath: 'Compliant registered SME contracts for linen, office maintenance, and courier runs.',
      },
      {
        title: 'Secure parcel pickup & e-commerce collection counters',
        demandDriver: 'Couriers often struggle with high-density addressing inside wards.',
        entryPath: 'Partnering with existing high-footfall tuckshops as verified pickup points.',
      },
    ],
  },
  {
    id: 'za_tembisa',
    name: 'Tembisa',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Ekurhuleni',
    lat: -25.9964,
    lon: 28.2268,
    corridor: 'Midrand–OR Tambo–Isando Industrial & Logistics Belt',
    briefingFocus: [
      'Strategic midpoint between Midrand tech parks, Kempton Park, and OR Tambo freight terminals.',
      'Strong afternoon/evening trade around Birch Acres, Oakmoor, and Phomolong retail nodes.',
      'Manufacturing shift workers create round-the-clock demand for transport and meals.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Staff Transport & Logistics Sub-Contracting',
        examples: 'Shift-worker shuttles, 1-ton bakkie deliveries, and warehouse staffing agencies',
        whyItThrives: 'Proximity to Isando, Chloorkop, and Midrand distribution warehouses.',
      },
      {
        sector: 'Private Clinics, Pharmacies & Early Childhood Centres',
        examples: 'Registered creches, aftercare centres, and cash-friendly GP/optometry rooms',
        whyItThrives: 'Growing young working-family base needing extended weekday hours.',
      },
      {
        sector: 'Home Improvement & Solar Backup Installers',
        examples: 'Gas refills, inverter technicians, and precast walling contractors',
        whyItThrives: 'Active homeowner upgrade market across newer extensions.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Forklift, warehousing & occupational safety micro-training',
        demandDriver: 'Surrounding logistics hubs constantly hire certified operators.',
        entryPath: 'Accredited short-course practical training linked to local recruitment desks.',
      },
      {
        title: 'Fresh produce aggregation & township butcher cold-packs',
        demandDriver: 'Working households prefer pre-portioned weekly family meat and veg packs.',
        entryPath: 'Direct sourcing from Springs/Joburg fresh produce markets with scheduled local drops.',
      },
    ],
  },
  {
    id: 'za_pretoria',
    name: 'Pretoria (Tshwane)',
    kind: 'city',
    province: 'Gauteng',
    municipality: 'City of Tshwane',
    lat: -25.7479,
    lon: 28.2293,
    corridor: 'Capital Administration, Research, Automotive & University Corridor',
    briefingFocus: [
      'Government departments, embassies, CSIR, and universities (UP/TUT/UNISA) anchor steady weekday service demand.',
      'Rosslyn and Silverton automotive plants drive precision engineering and supplier schedules.',
      'Strong student and young-professional demand in Hatfield, Brooklyn, and Menlyn.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Public-Sector Consulting, IT & Engineering',
        examples: 'GovTech integrators, civil/environmental engineering, and compliance consultancies',
        whyItThrives: 'Concentration of national ministries, regulators, and research councils.',
      },
      {
        sector: 'Automotive Component & Industrial Services',
        examples: 'Tooling, CNC machining, fleet servicing, and protective PPE suppliers',
        whyItThrives: 'Tshwane Automotive Special Economic Zone (TASEZ) supplier ecosystem.',
      },
      {
        sector: 'Student Housing, EdTech & Specialty Cafes',
        examples: 'Accredited NSFAS digs, tutoring hubs, and high-speed co-working cafes',
        whyItThrives: 'One of South Africa’s largest combined student populations.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Municipal & commercial solar/water telemetry auditing',
        demandDriver: 'Building owners seeking verifiable utility savings and backup uptime.',
        entryPath: 'Smart sub-metering and solar maintenance contracts for complexes and schools.',
      },
      {
        title: 'B2B supplier readiness for TASEZ automotive tiers',
        demandDriver: 'OEM plants require ISO-compliant local packaging, calibration, and logistics SMEs.',
        entryPath: 'Joining Tshwane SEZ incubation cohorts for Tier-2/Tier-3 supplier onboarding.',
      },
    ],
  },
  {
    id: 'za_mamelodi',
    name: 'Mamelodi',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Tshwane',
    lat: -25.7106,
    lon: 28.3821,
    corridor: 'Eastern Tshwane–Silverton Automotive & Retail Corridor',
    briefingFocus: [
      'Adjacent to Silverton/Waltloo automotive and manufacturing zones, linking industrial jobs with township retail.',
      'Mamelodi Mall, Denneboom hub, and Solomon Mahlangu Drive carry heavy commuter and taxi volume.',
      'Campus presence (UP Mamelodi) supports youth tutoring and digital services.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Fresh Produce, Poultry & Township Retail',
        examples: 'Walk-in mini-markets, live/dressed poultry depots, and bakery outlets',
        whyItThrives: 'Dense residential wards east of Pretoria with steady daily staple spend.',
      },
      {
        sector: 'Construction Materials & Artisan Trades',
        examples: 'Brickmaking yards, tilers, electricians, and roof-truss installers',
        whyItThrives: 'Ongoing home extensions and rental-unit developments.',
      },
      {
        sector: 'Entertainment, Shisa Nyama & Sound/Events Hire',
        examples: 'Marquee, PA, mobile toilet, and weekend hospitality operators',
        whyItThrives: 'Strong social calendar and community celebrations.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Industrial protective gear & canteen catering for Waltloo/Silverton',
        demandDriver: 'Nearby factories need reliable daily meal contracts and compliant PPE replenishment.',
        entryPath: 'Registered small-fleet catering and safety-wear supply directly to factory HR teams.',
      },
      {
        title: 'Youth coding, matric STEM labs & trades prep',
        demandDriver: 'Parents seeking affordable extra Maths/Science and artisan readiness.',
        entryPath: 'After-school study hubs using offline/multilingual CAPS study tools.',
      },
    ],
  },
  {
    id: 'za_soshanguve',
    name: 'Soshanguve',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Tshwane',
    lat: -25.5229,
    lon: 28.1003,
    corridor: 'Northern Tshwane–Rosslyn–TUT Campus Corridor',
    briefingFocus: [
      'TUT Soshanguve campus and Mabopane/Rosslyn industrial access shape student and commuter trade.',
      'Strong multilingual household base (Sepedi, Setswana, Xitsonga, isiZulu, Tshivenda).',
      'Expanding peri-urban fringes create room for small-scale agriculture and poultry.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Student Accommodation & Printing/Study Services',
        examples: 'Private student rooms, Wi-Fi hotspots, and thesis/assignment print shops',
        whyItThrives: 'Large student body clustered around Block L, H, and TUT corridors.',
      },
      {
        sector: 'Peri-Urban Poultry, Hydroponics & Pork Farming',
        examples: 'Broiler houses, egg trays, and spinach/tomato tunnel growers',
        whyItThrives: 'Land access on northern plots plus immediate local township demand.',
      },
      {
        sector: 'Hardware, Timber & Plumbing Yards',
        examples: 'Cement, roofing sheets, jojo tank stands, and solar geysers',
        whyItThrives: 'Continuous self-build housing across blocks.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Water-tank installation, filtration & borehole maintenance',
        demandDriver: 'Periodic municipal supply interruptions in northern Tshwane wards.',
        entryPath: 'Turnkey tank-plus-pump packages with quarterly filter servicing.',
      },
      {
        title: 'Cold-chain aggregation for small-scale peri-urban farmers',
        demandDriver: 'Small poultry and veg growers lose margin to middlemen or spoilage.',
        entryPath: 'Shared cooperative cold room supplying Soshanguve, Mabopane, and Ga-Rankuwa stores.',
      },
    ],
  },
  {
    id: 'za_ekurhuleni',
    name: 'Ekurhuleni (Germiston / OR Tambo)',
    kind: 'city',
    province: 'Gauteng',
    municipality: 'City of Ekurhuleni',
    lat: -26.2186,
    lon: 28.167,
    corridor: 'OR Tambo Aerotropolis & East Rand Manufacturing Belt',
    briefingFocus: [
      'South Africa’s busiest air-cargo and light-manufacturing belt spanning Germiston, Kempton Park, and Boksburg.',
      'Heavy freight movement along R21, N12, and N17 links mining equipment, plastics, and food plants.',
      'Export-oriented airfreight and cold-storage demand runs 24/7.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Precision Fabrication & Industrial Packaging',
        examples: 'Sheet-metal fabrication, corrugated boxes, pallets, and label printing',
        whyItThrives: 'Dense cluster of factories needing rapid local packaging and spares.',
      },
      {
        sector: 'Freight Forwarding, Clearing & Cold-Chain Warehousing',
        examples: 'Customs brokerage, bonded storage, and temperature-controlled airport shuttles',
        whyItThrives: 'Direct proximity to OR Tambo cargo terminals.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Circular plastics/pallet recycling & industrial waste recovery',
        demandDriver: 'Manufacturers facing tighter ESG packaging and waste-to-landfill rules.',
        entryPath: 'B2B collection, granulation, and refurbished pallet resale to warehouses.',
      },
      {
        title: 'Drone & thermal-camera industrial roof/solar inspections',
        demandDriver: 'Thousands of factory roofs across Wadeville, Isando, and Jet Park.',
        entryPath: 'Licensed commercial inspection reports paired with waterproofing/solar contractors.',
      },
    ],
  },
  {
    id: 'za_katlehong',
    name: 'Katlehong (Kathorus)',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'City of Ekurhuleni',
    lat: -26.3347,
    lon: 28.1516,
    corridor: 'Kathorus (Katlehong–Thokoza–Vosloorus) & Wadeville–Alrode Industrial Belt',
    briefingFocus: [
      'Direct feeder into Wadeville and Alrode factories along the N3 and R59 corridors.',
      'Sam Ntuli Mall and Spruitview anchors high-volume weekday and payday retail.',
      'Strong artisan metalworking, upholstery, and transport trade.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Metalwork, Carpentry & Upholstery Workshops',
        examples: 'Custom gates, couch re-upholstery, steel frames, and kitchen cabinetry',
        whyItThrives: 'Skilled artisan base and cheaper workshop space near industrial suppliers.',
      },
      {
        sector: 'Spaza Supply, Meat Markets & Fast Food',
        examples: 'Bulk maize/oil depots, grilled meat spots, and takeaway kitchens',
        whyItThrives: 'Large household density across Kathorus.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Factory-shift meal plans & safety-compliance laundry',
        demandDriver: 'Alrode and Wadeville plant workers need affordable hot meals and clean overalls.',
        entryPath: 'Small-business canteen partnerships with local plant HR departments.',
      },
      {
        title: 'E-waste & scrap-copper sorting with transparent weighing',
        demandDriver: 'High volume of discarded electronics and industrial offcuts.',
        entryPath: 'Certified micro-buyback hub feeding formal East Rand smelters and recyclers.',
      },
    ],
  },
  {
    id: 'za_sebokeng',
    name: 'Sebokeng (Vaal)',
    kind: 'township',
    province: 'Gauteng',
    municipality: 'Emfuleni',
    lat: -26.5784,
    lon: 27.8396,
    corridor: 'Vaal Triangle Industrial, Riverfront & VUT/NWU Campus Corridor',
    briefingFocus: [
      'Anchored by Sedibeng/Vaal manufacturing, VUT/NWU campuses, and Sebokeng Regional Hospital.',
      'Water/sanitation maintenance and power reliability remain key operational realities.',
      'Strong demand for affordable student/worker housing and local services.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Welding, Boiler/Mechanical & Fabrication Trades',
        examples: 'Industrial maintenance subcontractors, trailer builders, and fence fabricators',
        whyItThrives: 'Deep legacy of steel and engineering artisans in the Vaal.',
      },
      {
        sector: 'Student Housing, Salons & Neighbourhood Clinics',
        examples: 'Furnished rooms near VUT, beauty studios, and private pharmacies',
        whyItThrives: 'Steady student and hospital-worker spending.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Water-purification kiosks & greywater plumbing retrofits',
        demandDriver: 'Ongoing municipal water pressure/quality challenges across Emfuleni.',
        entryPath: 'Refill-station franchises and commercial filtration servicing.',
      },
      {
        title: 'Solar-mini-grid & green manufacturing skills hub',
        demandDriver: 'Vaal transition toward renewable energy and green hydrogen industrial projects.',
        entryPath: 'Artisan upskilling in solar PV mounting, electrical compliance, and welding certification.',
      },
    ],
  },

  // ================= WESTERN CAPE =================
  {
    id: 'za_cpt_city',
    name: 'Cape Town',
    kind: 'city',
    province: 'Western Cape',
    municipality: 'City of Cape Town',
    lat: -33.9249,
    lon: 18.4241,
    corridor: 'Port, Tech/BPO, Hospitality & Green-Economy Metro',
    briefingFocus: [
      'Peak-season tourism, port container turnaround, and global remote/BPO shifts set city rhythm.',
      'Coastal wind/rain fronts affect Table Bay maritime schedules and outdoor trades.',
      'High commercial rents push growth toward Woodstock, Salt River, Montague Gardens, and Century City.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Software, Fintech, Creative Studio & BPO Hubs',
        examples: 'UK/EU-facing customer operations, SaaS studios, film production, and UX agencies',
        whyItThrives: 'European time-zone alignment, talent base, and strong digital infrastructure.',
      },
      {
        sector: 'Specialty Food, Marine & Tourism Hospitality',
        examples: 'Artisanal food manufacturing, boutique lodges, tour operators, and boat maintenance',
        whyItThrives: 'Year-round global visitor inflow and high-margin export branding.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Water-saving smart irrigation & desalination/borehole maintenance',
        demandDriver: 'Strict commercial water efficiency and summer peak demand.',
        entryPath: 'IoT leak detection and greywater recycling retrofits for hotels and complexes.',
      },
      {
        title: 'Local language & green-tech BPO outsourcing bridges into townships',
        demandDriver: 'Rising CBD office costs driving firms toward decentralised hybrid hubs.',
        entryPath: 'Satellite BPO/admin desks in Mitchells Plain, Khayelitsha, and Bellville.',
      },
    ],
  },
  {
    id: 'za_khayelitsha',
    name: 'Khayelitsha',
    kind: 'township',
    province: 'Western Cape',
    municipality: 'City of Cape Town',
    lat: -34.0378,
    lon: 18.6745,
    corridor: 'False Bay–N2–Lookout Hill Enterprise & Youth Tech Belt',
    briefingFocus: [
      'Strong community radio, creative, and youth tech ecosystem around Lookout Hill and Bandwidth Barn.',
      'Heavy N2 commuter traffic into Somerset West, Bellville, and Cape Town CBD.',
      'Winter Cape storms require drainage-conscious logistics and weatherproof retail setups.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Coffee Shops, Artisan Bakeries & Township Hospitality',
        examples: 'Specialty coffee roasteries, shisa nyama lounges, and cultural experience tours',
        whyItThrives: 'Iconic local brands drawing both residents and Cape Town visitors.',
      },
      {
        sector: 'Digital Services, Youth Tech & Media Production',
        examples: 'Web/social studios, coworking hubs, photography, and local event streaming',
        whyItThrives: 'Active startup incubators and university-linked youth networks.',
      },
      {
        sector: 'Fresh Produce, Hardware & Cold-Chain Retail',
        examples: 'Corner mini-supermarkets, building-sand suppliers, and gas/paraffin depots',
        whyItThrives: 'Large consumer base across Site B, Site C, Harare, and Makhaza.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Decentralised BPO/customer-support satellite desks',
        demandDriver: 'Thousands of bilingual graduates spending hours commuting on the N2 daily.',
        entryPath: 'Solar-backed fibre workspace leasing seats to Cape Town tech/retail support teams.',
      },
      {
        title: 'Weather-resilient parcel lockers & e-commerce fulfilment',
        demandDriver: 'High courier surcharges and missed home deliveries across informal streets.',
        entryPath: 'Solar locker banks at Site C, Makhaza, and Khayelitsha Mall.',
      },
    ],
  },
  {
    id: 'za_gugulethu',
    name: 'Gugulethu',
    kind: 'township',
    province: 'Western Cape',
    municipality: 'City of Cape Town',
    lat: -33.9844,
    lon: 18.5674,
    corridor: 'Airport–NY1–Klipfontein Cultural & Logistics Belt',
    briefingFocus: [
      'Minutes from Cape Town International Airport, Epping Industrial, and Gugulethu Square.',
      'Strong heritage tourism and live-music hospitality draw weekend visitors.',
      'Tight industrial linkages with Epping food and packaging plants.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Heritage Dining, Guesthouses & Music Venues',
        examples: 'NY1 eateries, boutique B&Bs, and weekend lifestyle spaces',
        whyItThrives: 'Renowned hospitality identity right off the N2 airport corridor.',
      },
      {
        sector: 'Beauty, Fashion Tailoring & Event Decor',
        examples: 'Traditional attire tailors, hair studios, and wedding/event planners',
        whyItThrives: 'High repeat referral trade across Gugulethu, Nyanga, and Heideveld.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Airport-linked shuttle, tour & short-stay hospitality upgrades',
        demandDriver: 'Visitors arriving at Cape Town International wanting authentic local stays/experiences.',
        entryPath: 'Vetted guesthouse quality standards paired with airport transfers.',
      },
      {
        title: 'Industrial packaging & cold-logistics micro-contracts into Epping',
        demandDriver: 'Epping food processors need flexible local transport and cleaning vendors.',
        entryPath: 'Fleet-shared chilled delivery vans and food-safety certified cleaning crews.',
      },
    ],
  },
  {
    id: 'za_mitchells_plain',
    name: 'Mitchells Plain',
    kind: 'township',
    province: 'Western Cape',
    municipality: 'City of Cape Town',
    lat: -34.0486,
    lon: 18.6167,
    corridor: 'Metro South-East Commercial, Trade & Town Centre Hub',
    briefingFocus: [
      'Major retail and commuter rail/MyCiTi hub serving hundreds of thousands across Metro South-East.',
      'Strong home-based bakery, artisan trades, and vehicle-customization businesses.',
      'Proximity to Philippi Horticultural Area (PHA) enables fresh farm-to-kitchen links.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Home Bakeries, Catering & Halal Takeaways',
        examples: 'Artisan confectioners, spice blenders, samoosa/rotisserie wholesalers, and catering',
        whyItThrives: 'Deep culinary tradition and massive weekend family/events demand.',
      },
      {
        sector: 'Auto Spares, Sound & Mechanical Workshops',
        examples: 'Brake/clutch fitment, spares counters, and mobile diagnostic mechanics',
        whyItThrives: 'Heavy private and commuter vehicle density along Spine Road and AZ Berman.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Direct Philippi farm-fresh veg boxes & meal-prep kitchens',
        demandDriver: 'Rising supermarket produce costs despite nearby Philippi farms.',
        entryPath: 'Morning farm collection packing weekly family veg & spice hampers.',
      },
      {
        title: 'Accredited artisan trades hub (electrical, solar, plumbing)',
        demandDriver: 'Demand across False Bay and Southern Suburbs for reliable trade teams.',
        entryPath: 'Bundled trade co-op quoting maintenance contracts for sectional-title complexes.',
      },
    ],
  },
  {
    id: 'za_langa',
    name: 'Langa',
    kind: 'township',
    province: 'Western Cape',
    municipality: 'City of Cape Town',
    lat: -33.9433,
    lon: 18.5322,
    corridor: 'Oldest Cape Township Cultural Quarter & Epping–Pinelands Edge',
    briefingFocus: [
      'Rich heritage trail (Guga S’Thebe), craft workshops, and walking distance to Epping Industrial.',
      'High daytime foot traffic around King Langalibalele Drive and taxi/bus ranks.',
      'Close to Pinelands and CBD corporate offices.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Arts, Ceramics, Craft & Cultural Tourism',
        examples: 'Ceramicists, beadwork studios, walking-tour guides, and homestay hosts',
        whyItThrives: 'Strong heritage branding and easy 15-minute access from Cape Town CBD.',
      },
      {
        sector: 'Local Cafes, Food Stalls & Childcare',
        examples: 'Corner coffee/vetkoek spots, aftercare centres, and stationery shops',
        whyItThrives: 'Compact, walkable layout with steady daily community footfall.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Export e-commerce storefront for Langa craft & fashion makers',
        demandDriver: 'Tourists buy once in person; international online re-orders are underserved.',
        entryPath: 'Shared photography, packaging, and DHL/courier consolidation hub at Guga S’Thebe.',
      },
      {
        title: 'Corporate catering & barista supply to Pinelands/Century City',
        demandDriver: 'Nearby office parks seek local ethical catering vendors.',
        entryPath: 'Pre-order corporate breakfast/lunch boxes with guaranteed morning delivery.',
      },
    ],
  },
  {
    id: 'za_stellenbosch',
    name: 'Stellenbosch & Kayamandi',
    kind: 'township',
    province: 'Western Cape',
    municipality: 'Stellenbosch',
    lat: -33.9242,
    lon: 18.8473,
    corridor: 'Winelands Agri-Tech, University & Kayamandi Corridor',
    briefingFocus: [
      'University terms, wine harvest cycles, and weekend Winelands tourism set the economic tempo.',
      'Kayamandi sits directly beside Stellenbosch CBD and AgriSciences/tech campuses.',
      'Strong need for affordable transit, housing, and agri-tourism inclusion.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Wine-Tourism Hospitality, Food & Cultural Tours',
        examples: 'Kayamandi home-dining hosts, shuttle drivers, and estate hospitality staff agencies',
        whyItThrives: 'Global Winelands visitor traffic year-round.',
      },
      {
        sector: 'Agri-Tech, Student Services & Artisan Maintenance',
        examples: 'Irrigation tech, student laundry/printing, and building maintenance teams',
        whyItThrives: 'High-value agricultural estates and large university population.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Kayamandi-to-Estates farm-worker shuttles & heritage hospitality',
        demandDriver: 'Transport bottlenecks and tourist interest in authentic local cuisine.',
        entryPath: 'Scheduled commuter vans plus booked Winelands-cultural dining combos.',
      },
      {
        title: 'Cold-chain & artisanal food packaging for local smallholders',
        demandDriver: 'High-margin export and deli demand across Stellenbosch/Franschhoek.',
        entryPath: 'Shared FDA/HACCP-compliant micro-bottling and preserve kitchens.',
      },
    ],
  },
  {
    id: 'za_george',
    name: 'George (Garden Route)',
    kind: 'city',
    province: 'Western Cape',
    municipality: 'George',
    lat: -33.963,
    lon: 22.4617,
    corridor: 'Southern Cape Regional Services, Agri-Processing & Remote-Work Hub',
    briefingFocus: [
      'Fast-growing semigration hub with George Airport links to JHB/CPT and thriving Thembalethu/Pacaltsdorp corridors.',
      'Coastal rain systems and forestry/agri cycles shape construction and timber schedules.',
      'Strong medical, logistics, and hospitality growth.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Construction, Timber & Home-Estate Services',
        examples: 'Architects, solar installers, cabinetry, and estate landscaping contractors',
        whyItThrives: 'Sustained residential and commercial development along the Garden Route.',
      },
      {
        sector: 'Dairy, Berries, Hops & Cold Logistics',
        examples: 'Packhouses, agricultural equipment servicing, and refrigerated N2 transport',
        whyItThrives: 'Rich Southern Cape agricultural hinterland.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Skills training & accredited solar/building teams from Thembalethu',
        demandDriver: 'Construction firms face acute shortages of certified electricians and plumbers.',
        entryPath: 'Apprenticeship-to-subcontracting pipeline serving Garden Route estates.',
      },
      {
        title: 'Value-added berry/honey/botanical export packaging',
        demandDriver: 'Rising specialty retail demand in Cape Town and international markets.',
        entryPath: 'Small-batch freeze-drying, labelling, and courier consolidation.',
      },
    ],
  },

  // ================= KWAZULU-NATAL =================
  {
    id: 'za_durban',
    name: 'Durban (eThekwini)',
    kind: 'city',
    province: 'KwaZulu-Natal',
    municipality: 'eThekwini Metro',
    lat: -29.8587,
    lon: 31.0218,
    corridor: 'Port of Durban–Pinetown–Dube TradePort Logistics & Maritime Hub',
    briefingFocus: [
      'Subtropical humidity, summer storm runoff, and port container berth queues drive logistics planning.',
      'Key N3 freight corridor links Africa’s busiest container port to Gauteng.',
      'Growing Dube TradePort agro-airfreight and Umhlanga/Cornubia commercial nodes.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Maritime, Clearing, Trucking & Container Logistics',
        examples: 'Depot operators, customs clearing agents, diesel mechanics, and tarpaulin/rigging shops',
        whyItThrives: 'Port of Durban handles the majority of SA’s containerised imports/exports.',
      },
      {
        sector: 'FMCG Manufacturing, Textiles & Chemicals',
        examples: 'Jacobs/Mobeni food packagers, footwear/apparel factories, and hygiene chemical blenders',
        whyItThrives: 'Deep port-industrial estate infrastructure.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Storm-resilient drainage, roofing & cold-chain monitoring',
        demandDriver: 'Coastal storms and high humidity expose warehouse roof and power vulnerabilities.',
        entryPath: 'Preventative waterproofing, industrial dehumidification, and diesel/solar hybrid backups.',
      },
      {
        title: 'Dube TradePort perishable air-export aggregation',
        demandDriver: 'High global demand for KZN avocados, macadamias, and specialty floriculture.',
        entryPath: 'Certified packhouse aggregation for mid-sized KZN growers.',
      },
    ],
  },
  {
    id: 'za_umlazi',
    name: 'Umlazi',
    kind: 'township',
    province: 'KwaZulu-Natal',
    municipality: 'eThekwini Metro',
    lat: -29.9692,
    lon: 30.8926,
    corridor: 'South Durban Basin–MUT–Mega City Industrial & Retail Belt',
    briefingFocus: [
      'Directly borders South Durban industrial basin (Prospecton, Mobeni, Isipingo) and Mangosuthu University of Technology.',
      'Heavy commuter traffic at Umlazi Mega City and Philani Valley.',
      'Strong retail, auto-care, and youth creative economy.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Automotive, Fleet Care & Shuttles',
        examples: 'Tire/exhaust fitment, taxi/e-hailing detailing, and Prospecton worker shuttles',
        whyItThrives: 'Adjacency to Prospecton automotive assembly and South Basin depots.',
      },
      {
        sector: 'Student Digs, Catering & Township Lifestyle Retail',
        examples: 'MUT student accommodation, shisa nyama venues (Max’s Lifestyle corridor), and salons',
        whyItThrives: 'Large student and industrial-worker population with vibrant weekend spend.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Industrial PPE, welding & mechanical sub-contracting for South Basin',
        demandDriver: 'Refinery-zone logistics and Prospecton factories outsource maintenance.',
        entryPath: 'Safety-accredited SME maintenance crews based inside Umlazi.',
      },
      {
        title: 'Youth digital skills, phone repair & e-commerce fulfilment',
        demandDriver: 'MUT student body and dense wards eager for affordable tech services.',
        entryPath: 'Campus-adjacent repair + courier pickup/drop micro-hub.',
      },
    ],
  },
  {
    id: 'za_kwamashu',
    name: 'KwaMashu & Inanda (INK)',
    kind: 'township',
    province: 'KwaZulu-Natal',
    municipality: 'eThekwini Metro',
    lat: -29.7497,
    lon: 30.9765,
    corridor: 'INK (Inanda–Ntuzuma–KwaMashu) & Bridge City–Riverhorse–Cornubia Belt',
    briefingFocus: [
      'Bridge City, Phoenix Industrial, Riverhorse Valley, and Cornubia sit right on INK’s doorstep.',
      'Heritage sites (Inanda Heritage Route: Ohlange, Phoenix Settlement) support cultural tourism.',
      'Heavy commuter rail/bus/taxi interchange activity at KwaMashu Station.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Building Supplies, Hardware & Home Renovation',
        examples: 'Block yards, aluminium window makers, plumbing stores, and roofers',
        whyItThrives: 'Continuous upgrading of residential units and rental rooms.',
      },
      {
        sector: 'Independent Grocers, Takeaways & Bridal/Traditional Attire',
        examples: 'Beadwork designers, isiZulu traditional wear tailors, and bulk food depots',
        whyItThrives: 'Strong cultural celebrations and dense ward footfall.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Cornubia & Riverhorse warehouse/cold-store supplier link',
        demandDriver: 'Massive northern Durban logistics parks rely on INK labour and auxiliary vendors.',
        entryPath: 'Workforce transport, pallet repair, and on-site catering contracts.',
      },
      {
        title: 'Guided Inanda Heritage Route food & craft stopovers',
        demandDriver: 'Domestic school and international heritage tours often bypass local eateries.',
        entryPath: 'Pre-booked cultural lunch, craft, and museum trail packages.',
      },
    ],
  },
  {
    id: 'za_pietermaritzburg',
    name: 'Pietermaritzburg & Edendale',
    kind: 'city',
    province: 'KwaZulu-Natal',
    municipality: 'Msunduzi',
    lat: -29.6006,
    lon: 30.3794,
    corridor: 'KZN Provincial Capital, N3 Midlands Agro-Industrial & Edendale Corridor',
    briefingFocus: [
      'Provincial government administration, UKZN campus, and N3 freight midpoint shape weekday traffic.',
      'Greater Edendale carries major residential and commuter-retail activity west of the CBD.',
      'Timber, footwear, aluminium, and Midlands dairy/poultry surround the metro.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Footwear, Leather, Timber & Light Manufacturing',
        examples: 'Shoe factories, furniture workshops, packaging, and agri-feed suppliers',
        whyItThrives: 'Historic KZN footwear/timber cluster and N3 access.',
      },
      {
        sector: 'Government/Legal Services & Edendale Retail',
        examples: 'Attorneys, medical suites, Edendale Crossing retail, and fresh produce traders',
        whyItThrives: 'Provincial capital administrative spend and dense Edendale catchment.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Solar/water backup & facility management for CBD offices and schools',
        demandDriver: 'Ageing municipal grid and water reliability pressures in Msunduzi.',
        entryPath: 'Preventative plumbing, tank installation, and hybrid inverter leasing.',
      },
      {
        title: 'Agro-processing of Midlands dairy, broilers & fresh greens',
        demandDriver: 'Strong urban demand in Edendale and Durban for affordable packaged protein.',
        entryPath: 'Small-scale abattoir/cold-pack distribution hubs.',
      },
    ],
  },
  {
    id: 'za_richards_bay',
    name: 'Richards Bay & eSikhaleni',
    kind: 'city',
    province: 'KwaZulu-Natal',
    municipality: 'uMhlathuze',
    lat: -28.7807,
    lon: 32.0383,
    corridor: 'Richards Bay Port, IDZ, Minerals Smelting & Forestry Belt',
    briefingFocus: [
      'Deep-water bulk export port, aluminium/titanium smelting, and Zululand forestry drive heavy engineering.',
      'eSikhaleni and Empangeni supply the core skilled and semi-skilled industrial workforce.',
      'Humid subtropical coastal conditions require corrosion-resistant equipment.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Heavy Engineering, Hydraulics & Port Contracting',
        examples: 'Conveyor maintenance, welding, rigging, and heavy-truck servicing',
        whyItThrives: 'Continuous port terminal, smelter, and paper-mill shutdown maintenance.',
      },
      {
        sector: 'Contractor Accommodation & Timber Transport',
        examples: 'Guesthouses for shutdown crews, catering, and timber-haulage support',
        whyItThrives: 'Regular industrial turnaround projects bring hundreds of visiting specialists.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Richards Bay IDZ renewable-energy & clean-tech supplier readiness',
        demandDriver: 'New gas/solar/port expansion projects mandate local SME procurement.',
        entryPath: 'Certification in ISO safety, scaffolding, and non-destructive testing.',
      },
      {
        title: 'Subtropical horticulture & macadamia/pineapple value-add in Zululand',
        demandDriver: 'Export port proximity cuts inland haulage costs.',
        entryPath: 'Cold-pack drying and juice/pulp processing for regional smallholders.',
      },
    ],
  },

  // ================= EASTERN CAPE =================
  {
    id: 'za_gqeberha',
    name: 'Gqeberha (Port Elizabeth)',
    kind: 'city',
    province: 'Eastern Cape',
    municipality: 'Nelson Mandela Bay',
    lat: -33.9608,
    lon: 25.6022,
    corridor: 'Automotive OEM–Coega SEZ–Port Logistics Metro',
    briefingFocus: [
      'Automotive manufacturing, Coega SEZ, and two ports anchor industrial export employment.',
      'Water conservation and wind-energy integration remain central operational themes.',
      'Nelson Mandela University (NMU) drives youth tech and marine research.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Automotive Component Supply & Engineering',
        examples: 'Wiring harnesses, plastic moulding, CNC spares, and logistics milk-runs',
        whyItThrives: 'Major OEM plants in Kariega/Struandale and Coega.',
      },
      {
        sector: 'Port Logistics, Wool/Mohair & Citrus Exports',
        examples: 'Cold-storage packhouses, freight forwarding, and marine repairs',
        whyItThrives: 'Direct export gateway for Sundays River citrus and Karoo wool/mohair.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Wind/solar maintenance & battery microgrid servicing',
        demandDriver: 'Eastern Cape leads national wind-farm concentration around Nelson Mandela Bay.',
        entryPath: 'Technician certification in blade/electrical maintenance and commercial solar.',
      },
      {
        title: 'Greywater recovery & industrial water-efficiency retrofits',
        demandDriver: 'Multi-year drought memory keeps industrial water resilience a priority.',
        entryPath: 'Closed-loop washbay and factory water-recycling installations.',
      },
    ],
  },
  {
    id: 'za_motherwell',
    name: 'Motherwell & New Brighton',
    kind: 'township',
    province: 'Eastern Cape',
    municipality: 'Nelson Mandela Bay',
    lat: -33.8028,
    lon: 25.5886,
    corridor: 'Coega SEZ–Markman–Motherwell Workforce & Retail Belt',
    briefingFocus: [
      'Motherwell sits directly adjacent to Coega SEZ and Markman Industrial; New Brighton borders Struandale/Deal Party.',
      'High commuter volume along Addo Road and Uitenhage corridors.',
      'Strong community retail, artisan construction, and youth sports culture.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Worker Shuttles, Canteens & Hardware',
        examples: 'Site catering for Coega contractors, precast yards, and auto spares',
        whyItThrives: 'Proximity to Coega and Struandale plants.',
      },
      {
        sector: 'Township Groceries, Salons & Home Repairs',
        examples: 'Butcheries, mini-markets, welding shops, and mobile phone repairs',
        whyItThrives: 'Dense residential base across NU1–NU12 and Red Location.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Accredited welding, rigging & green-hydrogen/wind technician prep',
        demandDriver: 'Coega SEZ energy and port projects hire certified local artisans first.',
        entryPath: 'Trade-test bootcamps linked to Coega human-capital desks.',
      },
      {
        title: 'Solar-heated laundromats & affordable cold-storage hubs',
        demandDriver: 'High utility tariffs and shift-worker households.',
        entryPath: 'Coin/voucher wash-dry hubs near major taxi stops.',
      },
    ],
  },
  {
    id: 'za_east_london',
    name: 'East London (Buffalo City)',
    kind: 'city',
    province: 'Eastern Cape',
    municipality: 'Buffalo City',
    lat: -33.0153,
    lon: 27.9116,
    corridor: 'Buffalo City Auto-IDZ, River Port & Agro-Logistics Hub',
    briefingFocus: [
      'East London IDZ and automotive assembly anchor export manufacturing and supplier parks.',
      'Border/Amathole hinterland links pineapples, beef, dairy, and wool into Buffalo City.',
      'University of Fort Hare & WSU campuses support public-sector and health services.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Automotive Logistics, Plastics & Tooling',
        examples: 'Sequenced parts delivery, industrial cleaning, and steel fabrication',
        whyItThrives: 'ELIDZ supplier park and West Bank industrial hub.',
      },
      {
        sector: 'Pineapple/Citrus Processing & Coastal Hospitality',
        examples: 'Juice/canning supply chain, beachfront guesthouses, and medical suites',
        whyItThrives: 'Unique regional pineapple belt and provincial service catchment.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Pineapple-waste bio-packaging & agri-byproduct processing',
        demandDriver: 'Abundant pineapple leaf fibre and cannery pulp.',
        entryPath: 'Natural fibre/compostable packaging and livestock feed pellets.',
      },
      {
        title: 'Independent coastal tourism & conference shuttles',
        demandDriver: 'Growing Wild Coast / Sunshine Coast road-trip traffic.',
        entryPath: 'Bundled East London–Mdantsane–Chintsa cultural & nature itineraries.',
      },
    ],
  },
  {
    id: 'za_mdantsane',
    name: 'Mdantsane',
    kind: 'township',
    province: 'Eastern Cape',
    municipality: 'Buffalo City',
    lat: -32.9481,
    lon: 27.7676,
    corridor: 'Mdantsane NU1–NU18–Highway Bus/Taxi & Fort Jackson Industrial Belt',
    briefingFocus: [
      'One of South Africa’s largest townships, linked directly to Fort Jackson Industrial and East London CBD via the R102/N2.',
      'Mdantsane City Mall and Highway Rank drive intense daily retail.',
      'Rich boxing, music, and community enterprise heritage.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Retail, Butcheries, Bakeries & Traditional Medicine/Herbs',
        examples: 'High-turnover meat markets, bread depots, and pharmacy/wellness shops',
        whyItThrives: 'Huge multi-unit catchment spanning 18 Neighbourhood Units.',
      },
      {
        sector: 'Auto Spares, Panelbeating & Light Textile/Uniform Sewing',
        examples: 'School uniform makers, taxi spares, and welding/gate fabricators',
        whyItThrives: 'Steady local household spend and Fort Jackson proximity.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Reviving Fort Jackson light-manufacturing micro-units (CMT & food)',
        demandDriver: 'Affordable industrial shells sit minutes from skilled Mdantsane workers.',
        entryPath: 'Cooperative apparel/PPE sewing or spice/maize packaging.',
      },
      {
        title: 'Digital tutoring & nurse/artisan exam prep centres',
        demandDriver: 'Strong youth healthcare and public-service career demand.',
        entryPath: 'Study centres with offline CAPS/TVET prep and reliable Wi-Fi.',
      },
    ],
  },
  {
    id: 'za_mthatha',
    name: 'Mthatha & Ngangelizwe',
    kind: 'city',
    province: 'Eastern Cape',
    municipality: 'King Sabata Dalindyebo',
    lat: -31.5889,
    lon: 28.7844,
    corridor: 'OR Tambo District–N2–WSU–Wild Coast Regional Service Capital',
    briefingFocus: [
      'Commercial, hospital (Nelson Mandela Academic), and university capital for the entire former Transkei region.',
      'High rural-to-urban payday shopping spikes in CBD and Ngangelizwe/Slovo Park.',
      'N2 Wild Coast highway & bridge upgrades create construction and hospitality demand.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Wholesale Groceries, Building Supplies & Agri-Inputs',
        examples: 'Bulk cash-and-carry, hardware/roofing yards, seed/fertilizer depots',
        whyItThrives: 'Serves millions across surrounding rural villages.',
      },
      {
        sector: 'Private Medical, Legal & Guesthouse Hospitality',
        examples: 'Specialist practices, road-contractor lodges, and transport operators',
        whyItThrives: 'Regional administrative and N2 corridor hub.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Cold-chain rural egg, beef & vegetable aggregation',
        demandDriver: 'Rural producers struggle to get fresh goods into Mthatha supermarkets consistently.',
        entryPath: 'Collection bakkies + Mthatha grading/chilling depot.',
      },
      {
        title: 'Solar backup & water purification for clinics and guesthouses',
        demandDriver: 'Frequent rural-grid outages and infrastructure strain.',
        entryPath: 'Turnkey off-grid solar/inverter + rainwater filtration packages.',
      },
    ],
  },

  // ================= FREE STATE =================
  {
    id: 'za_bloemfontein',
    name: 'Bloemfontein & Mangaung',
    kind: 'city',
    province: 'Free State',
    municipality: 'Mangaung Metro',
    lat: -29.0852,
    lon: 26.1596,
    corridor: 'N1 Central Logistics, Judicial Capital, UFS & Mangaung Corridor',
    briefingFocus: [
      'Central geographic hub on the N1/N8 freight crossroads between Gauteng, Cape Town, and Gqeberha.',
      'High winter frost/dry swings require cold-weather energy and agricultural planning.',
      'UFS, CUT, Supreme Court of Appeal, and Mangaung townships drive steady institutional spend.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Agricultural Machinery, Livestock & Grain Services',
        examples: 'Agri-implements, feedlot nutrition, vet supplies, and grain transport',
        whyItThrives: 'Heart of central South Africa’s maize, cattle, and sheep economy.',
      },
      {
        sector: 'Legal, Medical, Student & N1 Transit Hospitality',
        examples: 'Advocate chambers, private hospitals, student flats, and truck-stop lodges',
        whyItThrives: 'Judicial capital + central overnight stop on national highways.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Solar-cold-storage & abattoir value-add for small livestock farmers',
        demandDriver: 'Growing middle-income meat demand in Mangaung and Botshabelo.',
        entryPath: 'Hygienic butcher-pack franchises sourcing directly from Free State feedlots.',
      },
      {
        title: 'Student EdTech, artisan solar & water-leak maintenance SMEs',
        demandDriver: 'Large UFS/CUT student population and municipal infrastructure needs.',
        entryPath: 'Accredited plumbing/electrical co-ops serving residential estates.',
      },
    ],
  },
  {
    id: 'za_botshabelo',
    name: 'Botshabelo & Thaba Nchu',
    kind: 'township',
    province: 'Free State',
    municipality: 'Mangaung Metro',
    lat: -29.2672,
    lon: 26.7254,
    corridor: 'N8 Eastern Mangaung Industrial Park & Commuter Belt',
    briefingFocus: [
      'Botshabelo Industrial Park sits on the N8 east of Bloemfontein toward Maseru border trade.',
      'Daily commuter corridor along the N8 requires reliable bus/taxi and roadside retail.',
      'Cold winter nights increase demand for efficient heating, gas, and insulated housing supplies.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Textiles/CMT, Furniture & Light Assembly',
        examples: 'School uniforms, workwear, mattress assembly, and brickyards',
        whyItThrives: 'Affordable industrial space in Botshabelo Industrial Park.',
      },
      {
        sector: 'Cross-Border Retail, Hardware & Poultry',
        examples: 'Building materials, feed/chick supply, and N8 commuter food hubs',
        whyItThrives: 'Strategic position between Bloemfontein and Lesotho.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Cross-border cold logistics & Lesotho-bound wholesale consolidation',
        demandDriver: 'High transport costs for small traders moving stock toward Maseru.',
        entryPath: 'Scheduled N8 shared-pallet deliveries for township spazas and hardware shops.',
      },
      {
        title: 'Clean-heating pellets, gas refill & solar geyser retrofits',
        demandDriver: 'Sub-zero Free State winter mornings spike household energy bills.',
        entryPath: 'Pay-as-you-go LP gas exchange cages and solar thermal installations.',
      },
    ],
  },
  {
    id: 'za_welkom',
    name: 'Welkom & Thabong',
    kind: 'township',
    province: 'Free State',
    municipality: 'Matjhabeng',
    lat: -27.9774,
    lon: 26.7351,
    corridor: 'Goldfields Renewal, Mining-Rehabilitation & Agri-Diversification Belt',
    briefingFocus: [
      'Matjhabeng is pivoting from deep-level gold mining toward solar farms, agri-processing, and tailings/scrap recovery.',
      'Thabong holds a large urban artisan and retail workforce.',
      'Flat terrain and strong sun hours favour commercial solar and logistics.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Engineering Workshops, Pumps & Mining Support',
        examples: 'Rewinding motors, hydraulic hoses, steel fabrication, and PPE supply',
        whyItThrives: 'Skilled engineering legacy serving active shafts and regional farms.',
      },
      {
        sector: 'Thabong Retail, Panelbeating & Poultry/Feed',
        examples: 'Auto bodywork, butcheries, hardware yards, and local takeaways',
        whyItThrives: 'Concentrated household spending in Thabong and Riebeeckstad.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Utility-scale solar O&M & mine-land rehabilitation contracting',
        demandDriver: 'New Free State renewable energy and environmental remediation projects.',
        entryPath: 'Forming compliant local civil/electrical maintenance teams.',
      },
      {
        title: 'Hydroponic veg & aquaculture inside repurposed industrial halls',
        demandDriver: 'Low industrial rents and central SA distribution access.',
        entryPath: 'Water-recirculating greenhouse modules supplying Goldfields supermarkets.',
      },
    ],
  },

  // ================= LIMPOPO =================
  {
    id: 'za_polokwane',
    name: 'Polokwane',
    kind: 'city',
    province: 'Limpopo',
    municipality: 'Polokwane',
    lat: -23.9045,
    lon: 29.4689,
    corridor: 'N1 Northern Logistics, Citrus/Avocado Agri & Platinum Services Capital',
    briefingFocus: [
      'Commercial capital of Limpopo linking Pretoria to Musina/Zimbabwe and eastern mines/farms.',
      'Strong retail, motor-trade, and agricultural machinery turnover.',
      'Warm semi-arid climate puts solar power and water storage top of mind.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Mining Supplies, Heavy Fleet & Commercial Real Estate',
        examples: '4x4/truck spares, drill consumables, guesthouses, and regional wholesalers',
        whyItThrives: 'Gateway to Mogalakwena/Burgersfort mines and Beitbridge corridor.',
      },
      {
        sector: 'Agri-Inputs, Citrus/Potato Logistics & Cold Rooms',
        examples: 'Packhouse equipment, irrigation piping, and refrigerated N1 haulage',
        whyItThrives: 'Limpopo produces huge shares of SA’s tomatoes, avocados, citrus, and potatoes.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Solar cold-rooms & dried-fruit/nut agro-processing',
        demandDriver: 'Grade-2/surplus citrus, mango, and avocado volumes often sell cheaply raw.',
        entryPath: 'Solar dehydrators, avocado-oil pressing, and packaged snack exports.',
      },
      {
        title: 'Water-drilling, solar-pump & smart-irrigation services',
        demandDriver: 'Rising demand from smallholdings and lodges across Capricorn District.',
        entryPath: 'Turnkey borehole-to-drip kits with mobile maintenance.',
      },
    ],
  },
  {
    id: 'za_seshego',
    name: 'Seshego',
    kind: 'township',
    province: 'Limpopo',
    municipality: 'Polokwane',
    lat: -23.8511,
    lon: 29.3926,
    corridor: 'Seshego Industrial–Polokwane CBD Growth Corridor',
    briefingFocus: [
      'Only minutes from Polokwane CBD, with its own light-industrial zone and growing retail malls.',
      'Strong commuter, artisan, and civil-service residential base.',
      'Steady demand for quality housing, transport, and local food processing.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Building Yards, Aluminium & Welding Fabrication',
        examples: 'Brickmaking, window frames, steel carports, and tiling contractors',
        whyItThrives: 'Continuous home construction across Seshego zones and extensions.',
      },
      {
        sector: 'Township Retail, Salons & Catering',
        examples: 'Butcheries, Kota/grill spots, event marquee hire, and bridal tailoring',
        whyItThrives: 'High household density and vibrant weekend events.',
      },
    ],
    growthOpportunities: [
      {
        title: 'B2B maize-milling, mopane/nut/peanut-butter & condiment packaging',
        demandDriver: 'Strong regional appetite for authentic Limpopo pantry staples in retail packs.',
        entryPath: 'Small food-grade unit in Seshego Industrial supplying local supermarkets.',
      },
      {
        title: 'Mobile solar & inverter servicing for township shops',
        demandDriver: 'Spaza fridges and salons lose stock/income during power dips.',
        entryPath: 'Lease-to-own lithium battery packs for corner butcheries and salons.',
      },
    ],
  },
  {
    id: 'za_mankweng',
    name: 'Mankweng (Turfloop)',
    kind: 'township',
    province: 'Limpopo',
    municipality: 'Polokwane',
    lat: -23.8861,
    lon: 29.7289,
    corridor: 'R71 University of Limpopo–Moria–Tzaneen Corridor',
    briefingFocus: [
      'Anchored by University of Limpopo, Mankweng Hospital, and Paledi Mall along the busy R71.',
      'Academic calendar and major religious pilgrimages create sharp seasonal demand peaks.',
      'Gateway between Polokwane and Tzaneen fruit-farming valleys.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Student Accommodation, Tech Repair & Print Hubs',
        examples: 'NSFAS student residences, laptop/phone repair, and academic printing',
        whyItThrives: 'More than 20,000 UL students plus hospital trainees.',
      },
      {
        sector: 'R71 Hospitality, Catering & Fresh Fruit Trade',
        examples: 'Guesthouses, takeaway kitchens, and roadside mango/avocado/banana stalls',
        whyItThrives: 'Heavy R71 pass-through traffic to Tzaneen and Kruger.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Student-focused co-study cafes, laundry & healthy meal subscriptions',
        demandDriver: 'Overcrowded residences and limited evening quiet study spaces.',
        entryPath: '24/7 solar-Wi-Fi study pods bundled with affordable hot-meal plans.',
      },
      {
        title: 'Fruit juice/pulp micro-processing linking Tzaneen growers to UL',
        demandDriver: 'Proximity to subtropical fruit farms and high youth beverage consumption.',
        entryPath: 'Cold-pressed local mango/avocado/citrus snacks sold on campus and Paledi Mall.',
      },
    ],
  },
  {
    id: 'za_thohoyandou',
    name: 'Thohoyandou',
    kind: 'city',
    province: 'Limpopo',
    municipality: 'Thulamela',
    lat: -22.9456,
    lon: 30.485,
    corridor: 'Vhembe Subtropical Agri, UNIVEN & Punda Maria/Kruger Gateway',
    briefingFocus: [
      'Rapidly expanding commercial town powered by UNIVEN, public administration, and Vhembe subtropical farming.',
      'High summer rainfall and lush valleys support macadamias, avocados, bananas, and tea.',
      'Strong Tshivenda language & cultural pride shapes local media and tourism.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Macadamia, Avocado, Banana & Livestock Trade',
        examples: 'Nurseries, nut cracking/drying, feed stores, and farm hardware',
        whyItThrives: 'One of South Africa’s richest smallholder & commercial subtropical zones.',
      },
      {
        sector: 'Shopping Centres, Student Housing & Cross-Border Wholesale',
        examples: 'Thavhani Mall ecosystem, lodges, and building-material depots',
        whyItThrives: 'Serves the entire Vhembe District.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Macadamia oil, dried mango & herbal tea value-add branding',
        demandDriver: 'Raw farm-gate crops capture a fraction of finished retail value.',
        entryPath: 'Small-scale roasting, cold-pressing, and e-commerce shipping nationwide.',
      },
      {
        title: 'Cultural & ecological tourism links to Lake Fundudzi and northern Kruger',
        demandDriver: 'Northern Kruger/Punda Maria travellers have few curated local cultural stops.',
        entryPath: 'Guided heritage trails, craft workshops, and boutique eco-lodges.',
      },
    ],
  },

  // ================= MPUMALANGA =================
  {
    id: 'za_mbombela',
    name: 'Mbombela (Nelspruit) & KaNyamazane',
    kind: 'city',
    province: 'Mpumalanga',
    municipality: 'City of Mbombela',
    lat: -25.4753,
    lon: 30.9694,
    corridor: 'N4 Maputo Corridor, Lowveld Citrus/Macadamia & Kruger Tourism Hub',
    briefingFocus: [
      'Busy N4 trade route between Gauteng and Maputo port, plus gateway to Kruger National Park.',
      'KaNyamazane, Matsulu, and Kabokweni anchor huge Lowveld township retail and commuter demand.',
      'University of Mpumalanga (UMP) adds growing youth research and agri-tech activity.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Tourism Lodges, Safari Fleet & Hospitality Supply',
        examples: 'Game-drive vehicle fitment, lodge linen/food supply, and tour transfers',
        whyItThrives: 'Steady international and domestic Kruger tourism.',
      },
      {
        sector: 'Citrus, Macadamia & Subtropical Packhouses',
        examples: 'Cold-chain export logistics, carton printing, and orchard irrigation',
        whyItThrives: 'Lowveld agricultural powerhouse exporting through Maputo and Durban.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Subtropical agro-processing & juice/snack co-packing',
        demandDriver: 'Abundant macadamias, litchis, mangoes, and citrus.',
        entryPath: 'Packaged healthy snacks and nut butters for Kruger lodges and N4 forecourts.',
      },
      {
        title: 'KaNyamazane & Matsulu hospitality/laundry B2B supply to lodges',
        demandDriver: 'Lowveld lodges spend heavily outsourcing laundry, fresh herbs, and pastries.',
        entryPath: 'Reliable morning-delivery bakery/herb/linen hubs along the R40/N4.',
      },
    ],
  },
  {
    id: 'za_kanyamazane',
    name: 'KaNyamazane',
    kind: 'township',
    province: 'Mpumalanga',
    municipality: 'City of Mbombela',
    lat: -25.4694,
    lon: 31.1819,
    corridor: 'N4 Eastern Mbombela–Crocodile Gorge Residential & Commuter Node',
    briefingFocus: [
      'Fastest-growing township hub east of Mbombela along the N4 toward Kruger/Malelane.',
      'Heavy weekday commuter flows to Mbombela, Riverside Government Complex, and Lowveld estates.',
      'Warm climate supports year-round fresh produce and outdoor construction trades.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Hardware, Plumbing & Residential Construction',
        examples: 'Sand/stone haulage, roofing crews, solar geysers, and tiling',
        whyItThrives: 'Ongoing middle-income housing expansion.',
      },
      {
        sector: 'Retail, Auto Care & Early Childhood Centres',
        examples: 'Mini-marts, car washes, creches, and takeaway kitchens',
        whyItThrives: 'Young working families commuting daily into Mbombela.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Lodge staff transport & N4 tourist convenience services',
        demandDriver: 'Sits directly between Mbombela and Kruger’s Malelane/Numbi gates.',
        entryPath: 'Clean, solar-powered roadside craft, coffee, and tire/auto check stops.',
      },
      {
        title: 'Shade-net herb, chilli & salad growing for Lowveld restaurants',
        demandDriver: 'Restaurants and lodges import fresh specialty greens from Gauteng.',
        entryPath: 'Quick-turnaround Lowveld micro-tunnel farms.',
      },
    ],
  },
  {
    id: 'za_emalahleni',
    name: 'eMalahleni (Witbank) & Vosman',
    kind: 'city',
    province: 'Mpumalanga',
    municipality: 'eMalahleni',
    lat: -25.8728,
    lon: 29.2553,
    corridor: 'Highveld Energy, Heavy Haulage, Mining & Just-Transition Belt',
    briefingFocus: [
      'Coal, ferrochrome, power generation, and heavy N4/N12 trucking dominate weekday operations.',
      'Vosman and KwaGuqa supply the primary industrial workforce and retail footfall.',
      'Growing pivot toward solar, battery storage, and industrial land rehabilitation.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Heavy-Truck Repairs, Hydraulics & Plant Hire',
        examples: 'Diesel diagnostics, tyre retreading, yellow-metal spares, and PPE stores',
        whyItThrives: 'Constant heavy haulage on the N4/N12 and surrounding collieries.',
      },
      {
        sector: 'Contractor Lodging, Canteens & Hardware',
        examples: 'Guesthouses, industrial meal packs, and welding supply shops',
        whyItThrives: 'Steady rotational plant maintenance contractors.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Just Energy Transition artisan reskilling & solar PV assembly',
        demandDriver: 'Power-station repurposing toward renewables and battery storage across Mpumalanga.',
        entryPath: 'Certifying highveld electricians and welders for utility solar/BESS builds.',
      },
      {
        title: 'Mine-water treatment & commercial filtration services',
        demandDriver: 'High local demand for clean potable and industrial process water.',
        entryPath: 'Mobile filtration servicing and tank systems for estates and depots.',
      },
    ],
  },
  {
    id: 'za_secunda',
    name: 'Secunda & eMbalenhle',
    kind: 'township',
    province: 'Mpumalanga',
    municipality: 'Govan Mbeki',
    lat: -26.5519,
    lon: 29.1058,
    corridor: 'Petrochemical Complex, Highveld Maize & eMbalenhle Workforce Hub',
    briefingFocus: [
      'Synthetic fuels/chemicals complex and highveld maize/soya farming anchor the regional economy.',
      'Annual industrial shutdowns bring sharp surges in contractor accommodation and services.',
      'eMbalenhle holds dense commuter and consumer retail demand.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Mechanical Maintenance, Scaffolding & Safety Supply',
        examples: 'Valve servicing, non-destructive testing, overalls, and safety boots',
        whyItThrives: 'Continuous petrochemical and mine maintenance.',
      },
      {
        sector: 'eMbalenhle Food Retail, Auto Spares & Rentals',
        examples: 'Guesthouses, butcheries, car repairs, and contractor backrooms',
        whyItThrives: 'High-income industrial payroll circulating locally.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Decarbonisation/green-chemistry SME support & biomass pellets',
        demandDriver: 'Highveld industry and maize farms generate huge agricultural residue.',
        entryPath: 'Briquetting/pelletising crop residue for clean industrial/domestic boilers.',
      },
      {
        title: 'Shutdown-ready modular catering & certified transport vans',
        demandDriver: 'Major planned maintenance shutdowns create bottlenecks every year.',
        entryPath: 'Pre-vetted, health-certified mobile kitchens and shuttle fleets.',
      },
    ],
  },

  // ================= NORTH WEST =================
  {
    id: 'za_rustenburg',
    name: 'Rustenburg & Boitekong',
    kind: 'city',
    province: 'North West',
    municipality: 'Rustenburg',
    lat: -25.6676,
    lon: 27.2421,
    corridor: 'Platinum Belt–N4–Sun City Hospitality & Mining Services Corridor',
    briefingFocus: [
      'Global platinum-group metals hub along the N4, flanked by Boitekong, Phokeng, and Tlhabane.',
      'Strong mining payroll fuels retail, vehicle sales, and housing.',
      'Weekend leisure corridor toward Magaliesberg and Pilanesberg/Sun City.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Mining Engineering, Conveyor & Ventilation Supply',
        examples: 'Pump repairs, rock-support steel, safety gear, and underground lighting',
        whyItThrives: 'Largest concentration of PGM mines globally.',
      },
      {
        sector: 'Retail Malls, Auto Workshops & Private Healthcare',
        examples: 'Vehicle servicing, medical centres, and Boitekong shopping nodes',
        whyItThrives: 'Fast-growing urban workforce across Rustenburg and Phokeng.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Hydrogen fuel-cell & commercial solar-backup services',
        demandDriver: 'PGM mines and commercial parks actively investing in off-grid solar/hydrogen.',
        entryPath: 'Local solar PV O&M and battery backup servicing for mines and estates.',
      },
      {
        title: 'Local vegetable/poultry supply contracts to mine hostels & lodges',
        demandDriver: 'Large mine catering firms and Pilanesberg lodges import fresh produce from Pretoria.',
        entryPath: 'Reliable Boitekong/Phokeng greenhouse & egg cooperatives.',
      },
    ],
  },
  {
    id: 'za_mahikeng',
    name: 'Mahikeng & Mmabatho',
    kind: 'city',
    province: 'North West',
    municipality: 'Mahikeng',
    lat: -25.8652,
    lon: 25.6442,
    corridor: 'North West Capital, NWU Campus & Gaborone/Botswana Cross-Border Gateway',
    briefingFocus: [
      'Provincial administrative centre, NWU Mahikeng campus, and key trade route to Gaborone (Botswana).',
      'Livestock, maize, and sunflower agriculture surround the town.',
      'Hot dry summers make solar energy and water resilience high-value.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Livestock Auctions, Feed & Cross-Border Trade',
        examples: 'Cattle feed depots, vet supplies, transport clearing, and wholesalers',
        whyItThrives: 'Direct Botswana border access and huge beef-ranching hinterland.',
      },
      {
        sector: 'Student Housing, Public Admin Suppliers & Print/IT',
        examples: 'Stationery/IT procurement, student rooms, and conference guesthouses',
        whyItThrives: 'Anchored by NWU and provincial ministries.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Meat processing, biltong & cold-packed beef for export/retail',
        demandDriver: 'Rich cattle herd often leaves the district live rather than value-added.',
        entryPath: 'Certified small abattoir & vacuum-pack distribution into Gauteng/Botswana.',
      },
      {
        title: 'Solar bore-pump installations for communal & commercial ranches',
        demandDriver: 'Dry climate and high diesel pumping costs.',
        entryPath: 'Mobile solar-pump fitment and remote tank telemetry.',
      },
    ],
  },
  {
    id: 'za_klerksdorp',
    name: 'Klerksdorp & Jouberton',
    kind: 'township',
    province: 'North West',
    municipality: 'City of Matlosana',
    lat: -26.8668,
    lon: 26.647,
    corridor: 'N12 Medical, Agri-Trade & Jouberton Workforce Corridor',
    briefingFocus: [
      'Regional private/public hospital hub and N12 commercial crossroads between Johannesburg and Kimberley.',
      'Jouberton and Alabama drive bustling local retail and trades.',
      'Deep maize, sunflower, and dairy belt around Matlosana.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Private Healthcare, Pharmacies & Medical Logistics',
        examples: 'Specialist clinics, medical labs, patient lodges, and courier runs',
        whyItThrives: 'Matlosana serves as the referral medical city for western North West.',
      },
      {
        sector: 'Grain/Feed Milling, Spares & Jouberton Retail',
        examples: 'Tractor spares, maize/animal feed, butcheries, and auto workshops',
        whyItThrives: 'Strong N12 agricultural and mining service catchment.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Medical-visitor guesthouses & non-emergency patient transport',
        demandDriver: 'Patients travel hundreds of kilometres from rural North West for clinics.',
        entryPath: 'Clean, affordable overnight stays and scheduled hospital shuttles.',
      },
      {
        title: 'Sunflower oil pressing & animal-feed pelletising SMEs',
        demandDriver: 'Abundant local grain/sunflower harvests.',
        entryPath: 'Modular cold-press oil extraction with high-protein oilcake sold to cattle farmers.',
      },
    ],
  },

  // ================= NORTHERN CAPE =================
  {
    id: 'za_kimberley',
    name: 'Kimberley & Galeshewe',
    kind: 'city',
    province: 'Northern Cape',
    municipality: 'Sol Plaatje',
    lat: -28.7282,
    lon: 24.7499,
    corridor: 'Provincial Capital, N12 Heritage, Sol Plaatje Univ & Solar/Mining Hub',
    briefingFocus: [
      'Administrative heart of the Northern Cape, powered by Sol Plaatje University (SPU), heritage tourism, and solar corridors.',
      'Galeshewe is a vibrant historic township directly connected to Kimberley CBD.',
      'High solar irradiance and dry heat drive renewable and water-saving investment.',
    ],
    thrivingBusinesses: [
      {
        sector: 'University Services, Heritage Tourism & Government',
        examples: 'Student digs, Big Hole hospitality, guesthouses, and legal/admin firms',
        whyItThrives: 'SPU expansion and provincial capital status.',
      },
      {
        sector: 'Solar Engineering, Heavy Tyres & Mining Spares',
        examples: 'PV installation teams, 4x4 outfitting, and diamond/iron-ore consumables',
        whyItThrives: 'Gateway to Northern Cape mines and solar parks.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Solar-PV cleaning, inverter diagnostics & battery maintenance',
        demandDriver: 'Northern Cape hosts SA’s highest density of utility and commercial solar.',
        entryPath: 'Dust-mitigation panel cleaning and thermal-inspection crews.',
      },
      {
        title: 'Galeshewe creative crafts, guesthouses & heritage trails',
        demandDriver: 'Visitors to the Big Hole rarely have easy curated access to Galeshewe history.',
        entryPath: 'Walking/cycling heritage loops paired with local dining and crafts.',
      },
    ],
  },
  {
    id: 'za_galeshewe',
    name: 'Galeshewe',
    kind: 'township',
    province: 'Northern Cape',
    municipality: 'Sol Plaatje',
    lat: -28.7161,
    lon: 24.7186,
    corridor: 'Galeshewe–Kimberley CBD–SPU Campus Corridor',
    briefingFocus: [
      'Historically rich community hub minutes from Sol Plaatje University and Kimberley CBD.',
      'Strong community retail, automotive trades, and youth sport/culture.',
      'Hot summers create consistent demand for cooling, ice, water, and shaded social venues.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Food, Cold Beverages, Ice & Hospitality',
        examples: 'Shisa nyama, bakeries, purified water/ice depots, and local lounges',
        whyItThrives: 'Long hot Northern Cape summers and loyal neighbourhood patronage.',
      },
      {
        sector: 'Auto Mechanics, Welding & Construction Trades',
        examples: 'Suspension/aircon repairs, steel gates, and home-extension builders',
        whyItThrives: 'Consistent demand from commuters and mining contractors.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Vehicle air-conditioning & solar-powered cold-room services',
        demandDriver: 'Extreme summer heat pushes aircon and refrigeration maintenance demand.',
        entryPath: 'Certified auto-AC recharge + commercial fridge repair workshop.',
      },
      {
        title: 'SPU student boarding & high-speed study hubs',
        demandDriver: 'Growing student numbers seeking safe, affordable housing.',
        entryPath: 'Accredited residential conversions with solar Wi-Fi.',
      },
    ],
  },
  {
    id: 'za_upington',
    name: 'Upington & Paballelo',
    kind: 'city',
    province: 'Northern Cape',
    municipality: 'Dawid Kruiper',
    lat: -28.4478,
    lon: 21.2561,
    corridor: 'Orange River Table-Grape/Raisin Belt, Solar Parks & Kgalagadi Gateway',
    briefingFocus: [
      'Green Kalahari oasis along the Orange River producing export table grapes, raisins, dates, and lucerne.',
      'Major solar thermal/PV corridor and gateway to Kgalagadi Transfrontier Park & Namibia.',
      'Paballelo provides core packhouse, logistics, and hospitality labour.',
    ],
    thrivingBusinesses: [
      {
        sector: 'Export Vineyards, Raisin Drying & Packhouses',
        examples: 'Cold-storage logistics, agricultural packaging, and irrigation engineering',
        whyItThrives: 'Unique irrigated desert microclimate producing early-season export fruit.',
      },
      {
        sector: 'Overland 4x4 Tourism, Lodges & Solar Contracting',
        examples: 'Safari outfitters, vehicle prep, contractor lodges, and solar O&M',
        whyItThrives: 'Strategic N10/N14 hub to Namibia, Augrabies, and Kgalagadi.',
      },
    ],
    growthOpportunities: [
      {
        title: 'Value-added raisin, date & artisanal grape-seed products',
        demandDriver: 'Export-grade fruit yields surplus/off-grade raisins ripe for health-snack packaging.',
        entryPath: 'Retail trail-mix, date-bar, and natural sweetener packing for national chains.',
      },
      {
        title: 'Solar-cooled packhouse storage & water-smart agri services',
        demandDriver: '40°C summer peaks make cold-chain uptime critical during harvest.',
        entryPath: 'Hybrid solar chiller retrofits and drip-line maintenance.',
      },
    ],
  },
];
