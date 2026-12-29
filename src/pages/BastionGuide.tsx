import Table from '@/components/Table';
import SectionLoading from '@/components/SectionLoading';
import ErrorDetails from '@/components/ErrorDetails';
import { BastionMobsProvider, useBastionMobs } from '@/contexts/BastionMobsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useEffect, useRef, useState } from 'react';
import { calculateViewportHeight, getElementHeight } from '@/utils/table-utils';
import { MONSTER_IMAGE_URL, TOOLTIP_POSITION } from '@/constants/index.ts';
import Tooltip from '@/components/Tooltip';
import {
  getCurrentEntryIndex,
  getMonsterName,
  getMvpOnlyMonsters,
  getWaveNotes,
  hideNonDangerousEarlyWaves,
  mergeSkippableWaves,
  REMINDER_NOTES,
  showOnlyDangerousFloorWaves,
} from '@/utils';
import type { BastionMonster } from '@/types';

const VIEWPORT_BOTTOM_GAP = 24;
const VIEWPORT_SAFETY_BUFFER = 12;
const MIN_SECTION_HEIGHT = 320;
/** Single source of truth for the `isMvpFloor` row highlight — change here to restyle every row. */
const MVP_FLOOR_ROW_CLASS = 'bg-yellow-300/10';

/** Renders a wave's mob/MVP list, or a generic "Mobs" placeholder for unresolved waves. */
const renderMonsterList = (monsters: BastionMonster[] | 'GENERIC') => {
  if (monsters === 'GENERIC') {
    return <span>Mobs</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-9 gap-y-1">
      {monsters.map((monster, monsterIndex) => (
        <span
          key={`${monster.monsterId ?? 'na'}-${monsterIndex}`}
          className="flex items-center gap-2.5"
        >
          {monster.monsterId && (
            <Tooltip
              content={
                <img
                  src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', `${monster.monsterId}`)}
                  alt={monster.monsterName}
                  className="w-auto h-auto"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              }
              placement={TOOLTIP_POSITION.BOTTOM}
              className="mx-auto"
            >
              <img
                src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', `${monster.monsterId}`)}
                alt={monster.monsterName}
                className="h-6 w-6"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </Tooltip>
          )}
          {getMonsterName(monster.monsterName, monster.isMvp)}
        </span>
      ))}
    </div>
  );
};

/**
 * Bastion wave/monster table, backed by {@link useBastionMobs}.
 *
 * Renders one of three states depending on the shared fetch:
 *
 * 1. **Loading** — {@link SectionLoading} is shown while `bastion_mobs.json` is being fetched.
 * 2. **Error** — {@link ErrorDetails} is shown with a retry button wired to `reload`.
 * 3. **Loaded** — three columns (stacked vertically on mobile) above a {@link Table}
 *    that is virtualised on `md`+ viewports and rendered as a plain table on mobile
 *    ({@link useIsMobile}) so the page scrolls naturally: "Filters" contains four
 *    checkboxes, "Legend" lists {@link REMINDER_NOTES}, and "Current MVP" shows the image,
 *    name, and ID of the weekly MVP selected from the final wave's `randomPool`:
 *    - Show only dangerous floor waves ({@link showOnlyDangerousFloorWaves}).
 *    - Only show MVP monsters, falling back to a generic "Mobs" label for waves with
 *      no MVP ({@link getMvpOnlyMonsters}); dangerous floor waves are exempt.
 *    - Merge skippable waves' monsters into the next kept wave ({@link mergeSkippableWaves}).
 *    - Hide non-dangerous waves 1-55 ({@link hideNonDangerousEarlyWaves}).
 *
 *    Rows flagged `isMvpFloor` get a soft yellow background (applied to the whole `<tr>`
 *    via `rowBackgroundClassNames`), and a Notes column shows an emoji per reminder flag
 *    ({@link getWaveNotes}), each with a tooltip showing its label matching the legend. A wave
 *    with a `randomPool` also displays the MVP selected by the weekly
 *    {@link getCurrentEntryIndex} rotation instead of its fixed MVP list.
 */
const BastionWaveTable = () => {
  const { waves, isLoading, hasError, reload } = useBastionMobs();
  const isMobile = useIsMobile();
  const [mergeSkippable, setMergeSkippable] = useState(false);
  const [hideEarlyWaves, setHideEarlyWaves] = useState(false);
  const [showOnlyDangerous, setShowOnlyDangerous] = useState(false);
  const [onlyShowMvps, setOnlyShowMvps] = useState(false);

  if (isLoading) {
    return <SectionLoading label="Loading waves..." />;
  }

  if (hasError) {
    return <ErrorDetails retryOnClick={reload} />;
  }

  let filteredWaves = mergeSkippable ? mergeSkippableWaves(waves) : waves;
  filteredWaves = hideEarlyWaves ? hideNonDangerousEarlyWaves(filteredWaves) : filteredWaves;
  filteredWaves = showOnlyDangerous ? showOnlyDangerousFloorWaves(filteredWaves) : filteredWaves;

  const mvpPool = waves.at(-1)?.randomPool ?? [];
  const mvpPoolDisplay = mvpPool[getCurrentEntryIndex(mvpPool.length)];

  return (
    <div className="flex flex-col md:h-full">
      <div className="flex flex-col gap-4 md:flex-row md:gap-2">
        <div className="w-full md:w-1/3 flex flex-col gap-2 text-slate-300">
          <strong>Filters:</strong>
          <label className="mb-2 flex w-fit items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={showOnlyDangerous}
              onChange={(event) => setShowOnlyDangerous(event.target.checked)}
            />{' '}
            Show only dangerous floors
          </label>
          <label className="mb-2 flex w-fit items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={onlyShowMvps}
              onChange={(event) => setOnlyShowMvps(event.target.checked)}
            />{' '}
            Only show MVPs (except dangerous floors)
          </label>
          <label className="mb-2 flex w-fit items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={mergeSkippable}
              onChange={(event) => setMergeSkippable(event.target.checked)}
            />{' '}
            Merge skippable waves into next wave
          </label>
          <label className="mb-2 flex w-fit items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={hideEarlyWaves}
              onChange={(event) => setHideEarlyWaves(event.target.checked)}
            />{' '}
            Hide waves 1-55 (except dangerous floors)
          </label>
        </div>
        <div className="w-full md:w-1/3 gap-2  flex flex-col text-slate-300">
          <strong>Legend:</strong>
          {Object.values(REMINDER_NOTES).map(({ emoji, label }) => (
            <span key={label} className="flex items-center text-sm gap-1.5">
              <span className="text-2xl leading-none">{emoji}</span>
              {label}
            </span>
          ))}
        </div>
        <div className="w-full md:w-1/3 flex flex-col gap-2 text-slate-300">
          <strong>Current MVP:</strong>
          <p className="flex flex-col items-center gap-1">
            <img
              src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', `${mvpPoolDisplay.monsterId}`)}
              alt={mvpPoolDisplay.monsterName}
              className="w-auto h-30"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
            <span>{mvpPoolDisplay.monsterName}</span>
            <span>ID: {mvpPoolDisplay.monsterId}</span>
          </p>
        </div>
      </div>
      <Table
        headers={[
          'Wave',
          'Mobs',
          'MVPs',
          <div key="notes-header" className="w-full text-center">
            Notes
          </div>,
        ]}
        enableVirtualization={!isMobile}
        virtualColumnWeights={[0.5, 3.5, 1.5, 1]}
        virtualRowHeight={30}
        virtualTableHeight={2000}
        compact
        rowClassNames={['px-3', '', 'text-center']}
        rowBackgroundClassNames={filteredWaves.map((wave) =>
          wave.remindersSetup.includes('isMvpFloor') ? MVP_FLOOR_ROW_CLASS : ''
        )}
        rows={filteredWaves.map((wave) => {
          const monstersToRender = onlyShowMvps ? getMvpOnlyMonsters(wave) : wave.monsters;
          const waveNotes = getWaveNotes(wave);
          const mobsToRender =
            monstersToRender === 'GENERIC'
              ? 'GENERIC'
              : monstersToRender.filter((monster) => !monster.isMvp);
          const mvpsToRender =
            monstersToRender === 'GENERIC'
              ? []
              : monstersToRender.filter((monster) => monster.isMvp);

          let randomMvp = null;
          if (wave.randomPool) {
            randomMvp = renderMonsterList([
              wave.randomPool[getCurrentEntryIndex(wave.randomPool.length)],
            ]);
          }

          return [
            wave.wave,
            renderMonsterList(mobsToRender),
            randomMvp ?? renderMonsterList(mvpsToRender),
            waveNotes.length > 0 ? (
              <div className="flex items-center justify-center gap-1.5">
                {waveNotes.map((note, noteIndex) => (
                  <Tooltip
                    key={`${note.label}-${noteIndex}`}
                    content={note.label}
                    placement={TOOLTIP_POSITION.BOTTOM}
                  >
                    <span className="text-2xl leading-none">{note.emoji}</span>
                  </Tooltip>
                ))}
              </div>
            ) : null,
          ];
        })}
        className="w-full"
      />
    </div>
  );
};

/**
 * Final-wave boss pool table, backed by {@link useBastionMobs}.
 *
 * Lists every MVP in the last wave's `randomPool` with its thumbnail, name, and ID.
 * Highlights the MVP selected by the weekly rotation.
 * Renders nothing while the shared fetch is loading/errored (handled by
 * {@link BastionWaveTable}) or when the final wave has no `randomPool`.
 */
const MvpPoolTable = () => {
  const { waves, isLoading, hasError } = useBastionMobs();

  if (isLoading || hasError) {
    return null;
  }

  const finalWave = waves.at(-1);
  const mvpPool = finalWave?.randomPool ?? [];

  if (!finalWave || mvpPool.length === 0) {
    return null;
  }

  const currentMvpIndex = getCurrentEntryIndex(mvpPool.length);

  return (
    <div className="text-slate-300">
      <strong>Wave {finalWave.wave} Boss Pool:</strong>
      <p className="mt-2 text-sm text-slate-200">
        The final boss is randomly selected from the following pool each week:
      </p>
      <Table
        headers={['Image', 'Boss', 'ID']}
        columnWidths={['20%', '40%', '40%']}
        rowBackgroundClassNames={mvpPool.map((_, index) =>
          index === currentMvpIndex ? MVP_FLOOR_ROW_CLASS : ''
        )}
        rows={mvpPool.map((monster) => [
          monster.monsterId ? (
            <img
              src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', `${monster.monsterId}`)}
              alt={monster.monsterName}
              className="w-auto h-20"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : null,
          monster.monsterName,
          monster.monsterId,
        ])}
        className="w-full"
      />
    </div>
  );
};

/**
 * Bastion guide page — displays the Bastion instance monster waves alongside a meteor timer.
 *
 * Handles two responsibilities:
 *
 * 1. **Wave/monster table** — {@link BastionWaveTable} reads shared data from
 *    {@link BastionMobsProvider} and renders it as a virtualised {@link Table},
 *    with the final wave's boss pool listed below it by {@link MvpPoolTable}.
 *
 * 2. **Viewport fitting** — on `md`+ viewports the outer grid measures its own top offset
 *    and the site footer's height on mount/resize so its content fills the remaining
 *    viewport space above the footer, matching the `fitViewport` behaviour used by
 *    {@link Table}. On mobile viewports ({@link useIsMobile}) the grid instead grows with
 *    its content, the wave table renders without virtualization, and the whole page
 *    scrolls naturally instead of using nested scroll areas.
 *
 */
export const BastionGuide = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const [sectionHeight, setSectionHeight] = useState<number>();

  useEffect(() => {
    if (isMobile) {
      setSectionHeight(undefined);
      return undefined;
    }

    const updateHeight = () => {
      if (!wrapperRef.current) {
        return;
      }

      const bounds = wrapperRef.current.getBoundingClientRect();
      const footerHeight = getElementHeight(document.querySelector('footer'));

      const nextHeight = calculateViewportHeight(bounds, 0, footerHeight, 0, 0, {
        viewportBottomGap: VIEWPORT_BOTTOM_GAP,
        viewportSafetyBuffer: VIEWPORT_SAFETY_BUFFER,
        minHeight: MIN_SECTION_HEIGHT,
        maxHeight: Number.MAX_SAFE_INTEGER,
      });

      setSectionHeight(nextHeight);
    };

    updateHeight();

    const resizeObserver = new ResizeObserver(() => {
      updateHeight();
    });

    if (wrapperRef.current) {
      resizeObserver.observe(wrapperRef.current);
    }

    window.addEventListener('resize', updateHeight);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, [isMobile]);

  return (
    <div
      ref={wrapperRef}
      className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-[8fr_3fr]"
      style={sectionHeight ? { height: `${sectionHeight}px` } : undefined}
    >
      <section aria-label="Bastion guide content" className="md:h-full md:overflow-y-auto">
        <BastionMobsProvider>
          <BastionWaveTable />
          <MvpPoolTable />
        </BastionMobsProvider>
      </section>
      <section className="h-150 md:h-full overflow-hidden">
        <iframe
          title="Meteor timer"
          src={`${import.meta.env.BASE_URL}/meteor_timer.html`}
          className="block h-full w-full border-0"
        />
      </section>
    </div>
  );
};

export default BastionGuide;
