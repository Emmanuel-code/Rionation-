export interface MissionStory {
  id: number;
  act: string;
  callsign: string;
  objective: string;
  sender: string;
  briefing: string;
  victoryNote: string;
}

export const STORY_PREMISE = {
  title: 'Operation Iron Horizon',
  hero: 'Cpl. Kael "Vanguard" Vance',
  handler: 'Cmdr. Mira Hayes · Horizon Command',
  synopsis:
    'Three days ago, the Iron Syndicate detonated the Helios Bio-Grid along the border, mutating the garrison and seizing the armored rail network to haul a live Singularity Warhead toward the Crimson Citadel. Cut off behind enemy lines, you are the last Horizon scout standing between the convoy and total blackout.',
  acts: [
    {
      act: 'Act I · Cut the Supply Line',
      sector: 'Overcast Frontier (Stages 1–5)',
      summary:
        'Breach occupied border towns, board the rolling munitions train, and bring down Iron Jaw guarding the mountain pass.',
    },
    {
      act: 'Act II · Stop the Bio-Foundry',
      sector: 'Amber Scrapyard (Stages 6–10)',
      summary:
        'Sabotage Syndicate smelters, outrun ruptured acid vats, sever Citadel radar gantries, and purge the Plague Matriarch.',
    },
    {
      act: 'Act III · End the Blackout',
      sector: 'Crimson Citadel (Stages 11–15)',
      summary:
        'Infiltrate the low-gravity midnight fortress, clear the Helios labs, and defeat Dreadwarden to disarm the Singularity Core.',
    },
  ],
  epilogue:
    'With Dreadwarden destroyed and the Singularity Warhead scuttled, the Helios Bio-Grid powers down across all three sectors. Evacuation choppers are inbound for Horizon extraction—the frontier survives.',
};

export const MISSION_STORIES: MissionStory[] = [
  {
    id: 1,
    act: 'Act I · Cut the Supply Line',
    callsign: 'OP 01 · Timber Breach',
    objective: 'Clear Timber Town & Reach Rail Yard',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Vanguard, Syndicate scouts turned Timber Town into sniper nests. Duck behind street cars to break line-of-sight and push to the rail yard.',
    victoryNote: 'Perimeter scouts neutralized. Forward rail tracks are in visual range.',
  },
  {
    id: 2,
    act: 'Act I · Cut the Supply Line',
    callsign: 'OP 02 · Highway Blockade',
    objective: 'Breach Convoy Checkpoints',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Armored riot squads sealed the canyon highway with fuel drums and trucks. Shoot the red barrels to crack their shields wide open.',
    victoryNote: 'Highway barricade shattered. Survivors along the ridge spotted moving east.',
  },
  {
    id: 3,
    act: 'Act I · Cut the Supply Line',
    callsign: 'OP 03 · Highland Viaduct',
    objective: 'Cross the Rigged Bridge',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Syndicate sappers wired the highland bridge to blow under weight. Keep moving across the girders and watch the bunker turrets.',
    victoryNote: 'Viaduct secured just ahead of the armored supply locomotive.',
  },
  {
    id: 4,
    act: 'Act I · Cut the Supply Line',
    callsign: 'OP 04 · Iron Convoy',
    objective: 'Fight Along the War-Train',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'That train carries warhead casings to the Scrapyard. Sweep every freight car roof, crouch under low gantries, and use Recon Zoom to spot snipers.',
    victoryNote: 'Munitions convoy crippled. Only the Frontier Gatekeeper stands ahead.',
  },
  {
    id: 5,
    act: 'Act I · Cut the Supply Line',
    callsign: 'OP 05 · Gatekeeper Iron Jaw',
    objective: 'Destroy Iron Jaw Weapon Pods',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Iron Jaw is locking the mountain pass. Take out its outer missile and plasma pods first to expose its molten core!',
    victoryNote: 'Iron Jaw is down! The route into the Amber Scrapyard is open.',
  },
  {
    id: 6,
    act: 'Act II · Stop the Bio-Foundry',
    callsign: 'OP 06 · Rust Smelter',
    objective: 'Infiltrate the Scrapyard Foundry',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Syndicate engineers are forging warhead shielding here. Watch the upper walkways—mortar walkers guard the slag yard.',
    victoryNote: 'Smelter perimeter breached. Cooling vat pressure is spiking underground.',
  },
  {
    id: 7,
    act: 'Act II · Stop the Bio-Foundry',
    callsign: 'OP 07 · Acid Ascent',
    objective: 'Climb Above the Rising Melt',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Helios cooling tanks ruptured! Climb the gantry catwalks ahead of the rising acid flood and fight your way to the top deck.',
    victoryNote: 'Made the upper catwalk clear of the spill. Fuel depot lies straight ahead.',
  },
  {
    id: 8,
    act: 'Act II · Stop the Bio-Foundry',
    callsign: 'OP 08 · Fuel Lockdown',
    objective: 'Sabotage Fuel Reserve & Survive Ambush',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Their armored rail engines refuel in this pit. Triggering the lockdown cuts their reserves—dig behind sandbags and clear every wave.',
    victoryNote: 'Fuel silos incinerated. Citadel transports are grounded.',
  },
  {
    id: 9,
    act: 'Act II · Stop the Bio-Foundry',
    callsign: 'OP 09 · Sky Gantry',
    objective: 'Sever Citadel Radar Uplinks',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'High conveyor spans feed targeting telemetry to the Citadel. Clear the sniper perches and reach the elevator uplink.',
    victoryNote: 'Targeting array severed. Entering the Plague Matriarch brood pit.',
  },
  {
    id: 10,
    act: 'Act II · Stop the Bio-Foundry',
    callsign: 'OP 10 · Plague Matriarch',
    objective: 'Purge the Hive Broodmother',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'That bio-hornet spawns every husk in the valley. Stay mobile, shatter its defense pods, and burn the exposed core.',
    victoryNote: 'Matriarch purged! The Helios mutagen strain is collapsing—push to the Citadel.',
  },
  {
    id: 11,
    act: 'Act III · End the Blackout',
    callsign: 'OP 11 · Obsidian Gate',
    objective: 'Breach the Citadel Outer Wall',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Orbital gravity dampeners are active inside the Citadel walls. Use high jumps and cover peeks to overwhelm elevated turrets.',
    victoryNote: 'Outer wall breached. Bio-research wing is dead ahead.',
  },
  {
    id: 12,
    act: 'Act III · End the Blackout',
    callsign: 'OP 12 · Bio-Bunker',
    objective: 'Clear Containment Wing & Core',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'You are inside the Helios containment vault. Watch low ceiling beams, clear the lockdown guards, and destroy the exit bunker core.',
    victoryNote: 'Containment wing neutralized. Ascending toward the Citadel spires.',
  },
  {
    id: 13,
    act: 'Act III · End the Blackout',
    callsign: 'OP 13 · Walker Gauntlet',
    objective: 'Push Through Heavy Armor Row',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Heavy Mortar Walkers hold the inner courtyard. Scout their range with Zoom and strike their top reactor domes for 3× critical damage.',
    victoryNote: 'Armor row dismantled. Only the upper rooftops separate you from Dreadwarden.',
  },
  {
    id: 14,
    act: 'Act III · End the Blackout',
    callsign: 'OP 14 · Midnight Rooftops',
    objective: 'Break the Dreadwarden Guard',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'Dreadwarden’s elite snipers and shield shock-troops line the final skyline. Use every building and barricade on your way to the summit.',
    victoryNote: 'Final perimeter shattered. Singularity Core chamber unlocked.',
  },
  {
    id: 15,
    act: 'Act III · End the Blackout',
    callsign: 'OP 15 · Singularity Core',
    objective: 'Defeat Dreadwarden & End Helios',
    sender: 'CMDR. MIRA HAYES',
    briefing:
      'This is it, Vanguard—General Dreadwarden guards the Singularity Warhead. Destroy his weapon pods, shatter the core, and bring our people home!',
    victoryNote: 'Dreadwarden defeated and the Singularity Warhead disarmed. Mission complete!',
  },
];

export function getMissionStory(levelId: number): MissionStory {
  return (
    MISSION_STORIES[Math.max(0, Math.min(MISSION_STORIES.length - 1, levelId - 1))] ??
    MISSION_STORIES[0]
  );
}
