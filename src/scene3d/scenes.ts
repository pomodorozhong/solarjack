// Twenty places to play. Each one sets its own light, palette, shading style,
// table, dealer and surroundings. The player sits at +z looking towards -z;
// the dealer is at z = -1.5, so most scenery lives beyond that and to the sides.

import type {SceneDef} from './kit.ts'
import {rooftopGarden} from './scenes/01-rooftop-garden.ts'
import {tidalLagoon} from './scenes/02-tidal-lagoon.ts'
import {glasshouseAtNoon} from './scenes/03-glasshouse-at-noon.ts'
import {geothermalCavern} from './scenes/04-geothermal-cavern.ts'
import {windRidgeAtDawn} from './scenes/05-wind-ridge-at-dawn.ts'
import {salvageWorkshop} from './scenes/06-salvage-workshop.ts'
import {myceliumGrove} from './scenes/07-mycelium-grove.ts'
import {underseaDome} from './scenes/08-undersea-dome.ts'
import {solarDesert} from './scenes/09-solar-desert.ts'
import {snowboundCabin} from './scenes/10-snowbound-cabin.ts'
import {neonNightMarket} from './scenes/11-neon-night-market.ts'
import {lampLitLibrary} from './scenes/12-lamp-lit-library.ts'
import {orbitalGarden} from './scenes/13-orbital-garden.ts'
import {monsoonTerrace} from './scenes/14-monsoon-terrace.ts'
import {inkWashStage} from './scenes/15-ink-wash-stage.ts'
import {sunsetSleeperCar} from './scenes/16-sunset-sleeper-car.ts'
import {stainedGlassNave} from './scenes/17-stained-glass-nave.ts'
import {blueprintRoom} from './scenes/18-blueprint-room.ts'
import {autumnCourtyard} from './scenes/19-autumn-courtyard.ts'
import {stormLighthouse} from './scenes/20-storm-lighthouse.ts'

export const SCENES: SceneDef[] = [
  rooftopGarden,
  tidalLagoon,
  glasshouseAtNoon,
  geothermalCavern,
  windRidgeAtDawn,
  salvageWorkshop,
  myceliumGrove,
  underseaDome,
  solarDesert,
  snowboundCabin,
  neonNightMarket,
  lampLitLibrary,
  orbitalGarden,
  monsoonTerrace,
  inkWashStage,
  sunsetSleeperCar,
  stainedGlassNave,
  blueprintRoom,
  autumnCourtyard,
  stormLighthouse,
]
