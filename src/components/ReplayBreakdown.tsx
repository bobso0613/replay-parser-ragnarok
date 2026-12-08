import type { IParsedReplay, ReplayBreakdownProps } from '@/types';
import React, { useEffect } from 'react';
import SkeletonLoader from './SkeletonLoader';
import { getMonsterName, parseReplayOutput } from '@/utils';
import Table from './Table';
import commaNumber from 'comma-number';
import prettyMilliseconds from 'pretty-ms';
import DropdownSelect from './DropdownSelect';
import HorizontalTabs from './HorizontalTabs';
import PlayerDetailContent from './PlayerDetailContent';
import StickyButton from './StickyButton';
import TextImage from './TextImage';
import { MONSTER_IMAGE_URL, TEXT_IMAGE_VARIANTS, TOOLTIP_POSITION } from '@/constants/index.ts';
import { useModal } from '@/contexts/ModalContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import Tooltip from './Tooltip';

type TabContentWithStickyProps = {
  children: React.ReactNode;
};

type NestedHeaderProps = {
  headers: Array<{ key: string; label: React.ReactNode }>;
  columnWidths: Array<number | string>;
};

/** Converts a column width value to an inline `width` style object. */
const getColumnWidthStyle = (columnWidth: number | string): React.CSSProperties => {
  if (typeof columnWidth === 'number') {
    return { width: `${columnWidth}px` };
  }

  return { width: columnWidth };
};

/** Resolves a share path to an absolute URL, leaving already-absolute URLs untouched. */
const resolveAbsoluteShareLink = (path: string): string => {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}${normalizedPath}`;
};

/**
 * Renders a row of column header labels with explicit widths for nested table sections.
 *
 * Used inside breakdown tabs to display a sticky sub-header that aligns with
 * the virtualised table columns below it.
 */
const NestedHeader: React.FC<NestedHeaderProps> = ({ headers, columnWidths }) => {
  return (
    <div className=" border-slate-200/50 pt-3">
      <div className="flex text-left font-bold uppercase tracking-wide text-slate-200">
        {headers.map((header, index) => (
          <div
            key={header.key}
            className="shrink-0 px-4 last:pr-0"
            style={getColumnWidthStyle(columnWidths[index] ?? 'auto')}
          >
            {header.label}
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Wraps tab panel content in a scroll container and mounts a
 * {@link StickyButton} that floats to the bottom-right corner.
 *
 * The ref is forwarded to the inner `<div>` so that `StickyButton` can
 * resolve the correct scrollable target.
 */
const TabContentWithSticky: React.FC<TabContentWithStickyProps> = ({ children }) => {
  const contentRef = React.useRef<HTMLDivElement>(null);

  return (
    <div ref={contentRef} className="relative">
      {children}
      <StickyButton scrollContainerRef={contentRef} />
    </div>
  );
};

/**
 * Main breakdown view for a parsed replay.
 *
 * Renders six {@link HorizontalTabs} panels:
 *
 * 1. **Per Monster** — damage, participants, and skill breakdown per unique monster type.
 * 2. **Per Player** — total damage dealt, MVP damage share, highest hit, and skill breakdown.
 * 3. **Skill Usage** — support-skill cast counts aggregated across all players.
 * 4. **Deaths** — players who died at least once, sorted by death count.
 * 5. **MVP** — players who earned MVP kills, sorted by kill count.
 * 6. **Skill Breakdown** — total skill casts per player across all skill types.
 *
 * Data transformation from raw API output is performed by {@link parseReplayOutput}.
 * Player labels and their job-icon tooltip triggers open the shared modal with
 * the selected player's detail content.
 * Breakdown tables scroll with the page on mobile and are virtualized on larger screens.
 *
 * @param props - {@link ReplayBreakdownProps}
 */
const ReplayBreakdown: React.FC<ReplayBreakdownProps> = ({ apiResponse = null, fileName = '' }) => {
  const { openModal } = useModal();
  const isMobile = useIsMobile();
  const [isParsingDone, setIsParsingDone] = React.useState<boolean>(false);
  const [isLinkCopied, setIsLinkCopied] = React.useState<boolean>(false);
  const [replayToDisplay, setReplayToDisplay] = React.useState<IParsedReplay | null>(null);
  const hasRun = React.useRef(false);
  const [mobMode, setMobMode] = React.useState<number>(0);
  const [virtualTableHeight, setVirtualTableHeight] = React.useState<number>(780);
  const replaySharePath = `${import.meta.env.VITE_REPLAY_URL_SHARE}`.replace(
    'ID_HERE',
    apiResponse?.outputId ?? ''
  );
  const COPY_PASTED_LINK = resolveAbsoluteShareLink(replaySharePath);

  const handleCopyOutputLink = async () => {
    try {
      await navigator.clipboard.writeText(COPY_PASTED_LINK);
      setIsLinkCopied(true);
      window.setTimeout(() => {
        setIsLinkCopied(false);
      }, 1500);
    } catch {
      setIsLinkCopied(false);
    }
  };

  const handleOpenModal = (playerId: string) => {
    const playerDetails = replayToDisplay?.playerDetails.find(
      (details) => details.playerId === playerId
    );

    if (!playerDetails) {
      return;
    }

    openModal({
      title: (
        <div className="flex items-center gap-3 whitespace-nowrap">
          <span>Details of </span>
          <TextImage
            variant={TEXT_IMAGE_VARIANTS.JOB}
            keyId={playerDetails.jobId}
            keyInfo={playerDetails.playerName}
            title={playerDetails.jobName}
          />
        </div>
      ),
      content: <PlayerDetailContent {...playerDetails} />,
    });
  };

  useEffect(() => {
    const updateVirtualTableHeight = () => {
      const nextHeight = Math.max(320, Math.floor(window.innerHeight - 220));
      setVirtualTableHeight(nextHeight);
    };

    updateVirtualTableHeight();
    window.addEventListener('resize', updateVirtualTableHeight);

    return () => {
      window.removeEventListener('resize', updateVirtualTableHeight);
    };
  }, []);

  useEffect(() => {
    if (!hasRun.current && replayToDisplay === null && apiResponse) {
      const parsedOutput = parseReplayOutput(apiResponse);
      hasRun.current = true;
      setReplayToDisplay(parsedOutput);
    }

    return () => {};
  }, [apiResponse]);

  useEffect(() => {
    if (replayToDisplay !== null) {
      setIsParsingDone(true);
    }
    return () => {};
  }, [replayToDisplay]);

  return isParsingDone && replayToDisplay ? (
    <div className="flex min-w-0 flex-col">
      <HorizontalTabs
        extraContent={
          <div className="flex min-w-0 items-center gap-3">
            <div className="truncate">
              Showing file: <strong>{fileName ? `${fileName}` : ''}</strong>
            </div>
            <button
              type="button"
              onClick={handleCopyOutputLink}
              className="shrink-0 rounded-md border bg-blue-400/40 border-slate-500/60 px-2.5 py-1 text-slate-200 hover:border-slate-300 hover:text-white"
            >
              {isLinkCopied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        }
        tabs={[
          {
            id: 'summary',
            label: 'Summary',
            content: (
              <div className="flex flex-col gap-4">
                <h2 className="text-slate-200">Summary</h2>
                <div className="flex flex-col md:flex-row gap-4">
                  <div className="min-w-0 basis-full md:basis-1/2">
                    <h3 className="text-slate-200 text-xl">Top Damage</h3>
                    <Table
                      headers={['Player Name', 'Total Damage', 'MVP Damage', 'Highest Burst']}
                      sortableColumns={[0, 1, 2, 3]}
                      sortValues={replayToDisplay.breakdownPerPlayer.map((player) => [
                        player.playerName,
                        player.totalDamageDealt,
                        player.totalDamageDealthMvps,
                        player.highestDamage.damage,
                      ])}
                      rows={replayToDisplay.breakdownPerPlayer.map((player) => [
                        <TextImage
                          key={player.playerId}
                          variant={TEXT_IMAGE_VARIANTS.JOB}
                          keyId={player.jobId}
                          keyInfo={player.playerName}
                          title={player.jobName}
                          onTextClick={() => handleOpenModal(player.playerId)}
                        />,
                        player.highestDamage.damage ? commaNumber(player.totalDamageDealt) : 'N/A',
                        player.highestDamage.damage
                          ? commaNumber(player.totalDamageDealthMvps)
                          : 'N/A',
                        player.highestDamage.damage
                          ? commaNumber(player.highestDamage.damage)
                          : 'N/A',
                      ])}
                      className="w-full"
                    />
                  </div>
                  <div className="min-w-0 basis-full md:basis-1/2">
                    <h3 className="text-slate-200 text-xl">Top MVPs</h3>
                    <Table
                      headers={['Player Name', 'Total MVPs']}
                      sortableColumns={[0, 1]}
                      sortValues={replayToDisplay.mvpBreakdown.map((player) => [
                        player.playerName,
                        player.mvpCount,
                      ])}
                      rows={replayToDisplay.mvpBreakdown.map((player) => [
                        <TextImage
                          key={player.playerId}
                          variant={TEXT_IMAGE_VARIANTS.JOB}
                          keyId={player.jobId}
                          keyInfo={player.playerName}
                          title={player.jobName}
                          onTextClick={() => handleOpenModal(player.playerId)}
                        />,
                        commaNumber(player.mvpCount),
                      ])}
                      className="w-full"
                    />
                  </div>
                </div>
                <div className="flex flex-col md:flex-row gap-4 mt-4">
                  <div className="min-w-0 basis-full md:basis-1/2">
                    <h3 className="text-slate-200 text-xl">Top Deaths</h3>
                    <Table
                      headers={['Player Name', 'Total Deaths']}
                      sortableColumns={[0, 1]}
                      sortValues={replayToDisplay.deathBreakdown.map((player) => [
                        player.playerName,
                        player.deathCount,
                      ])}
                      rows={replayToDisplay.deathBreakdown.map((player) => [
                        <TextImage
                          key={player.playerId}
                          variant={TEXT_IMAGE_VARIANTS.JOB}
                          keyId={player.jobId}
                          keyInfo={player.playerName}
                          title={player.jobName}
                          onTextClick={() => handleOpenModal(player.playerId)}
                        />,
                        commaNumber(player.deathCount),
                      ])}
                      className="w-full"
                    />
                  </div>
                  <div className="min-w-0 basis-full md:basis-1/2">
                    <h3 className="text-slate-200 text-xl">Top Skill Usage</h3>
                    <Table
                      headers={['Player Name', 'Total Skill Usage']}
                      sortableColumns={[0, 1]}
                      sortValues={replayToDisplay.skillUsageBreakdown.map((player) => [
                        player.playerName,
                        player.skillUsageCount,
                      ])}
                      rows={replayToDisplay.skillUsageBreakdown.map((player) => [
                        <TextImage
                          key={player.playerId}
                          variant={TEXT_IMAGE_VARIANTS.JOB}
                          keyId={player.jobId}
                          keyInfo={player.playerName}
                          title={player.jobName}
                          onTextClick={() => handleOpenModal(player.playerId)}
                        />,
                        commaNumber(player.skillUsageCount),
                      ])}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'players',
            label: 'Breakdown per Player',
            content: (
              <TabContentWithSticky>
                <h2 className="text-slate-200">Breakdown Per Player</h2>
                <Table
                  headers={[
                    'Player Name',
                    'Total Damage',
                    'MVP Damage',
                    'Highest Damage',
                    <div key="skill-breakdown-header">
                      <div className="text-center mb-1">Skill Breakdown</div>
                      <NestedHeader
                        headers={[
                          { key: 'skill-name', label: 'Skill Name' },
                          { key: 'total-damage', label: 'Total Damage' },
                          { key: 'hit-count', label: 'No. of Hits' },
                          { key: 'highest-damage', label: 'Highest Damage' },
                        ]}
                        columnWidths={['30%', '25%', '15%', '30%']}
                      />
                    </div>,
                  ]}
                  enableVirtualization={!isMobile}
                  virtualColumnWeights={[1, 1, 1, 1, 3]}
                  virtualRowHeight={220}
                  virtualTableHeight={virtualTableHeight}
                  sortableColumns={[0, 1, 2]}
                  sortValues={replayToDisplay.breakdownPerPlayer.map((player) => [
                    player.playerName,
                    player.totalDamageDealt,
                    player.totalDamageDealthMvps,
                  ])}
                  rows={replayToDisplay.breakdownPerPlayer.map((player) => [
                    <TextImage
                      key={player.playerId}
                      variant={TEXT_IMAGE_VARIANTS.JOB}
                      keyId={player.jobId}
                      keyInfo={player.playerName}
                      title={player.jobName}
                      onTextClick={() => handleOpenModal(player.playerId)}
                    />,
                    player.highestDamage.damage ? commaNumber(player.totalDamageDealt) : 'N/A',
                    player.highestDamage.damage ? commaNumber(player.totalDamageDealthMvps) : 'N/A',
                    player.highestDamage.damage ? (
                      <div key={`${player.playerId}-highest`}>
                        {commaNumber(player.highestDamage.damage)}
                        <br />
                        <TextImage
                          textBefore={<i>using</i>}
                          variant={TEXT_IMAGE_VARIANTS.SKILL}
                          keyId={player.highestDamage.skillId}
                          keyInfo={player.highestDamage.skillName}
                        />
                        <i>vs.</i>{' '}
                        {getMonsterName(
                          player.highestDamage.monsterName,
                          player.highestDamage.isMvp
                        )}
                      </div>
                    ) : (
                      'N/A'
                    ),
                    player.skillDamages.length > 0 ? (
                      <Table
                        headers={[]}
                        columnWidths={['30%', '25%', '15%', '30%']}
                        compact
                        rows={player.skillDamages.map((skill) => [
                          <TextImage
                            key={skill.skillId}
                            keyId={skill.skillId}
                            keyInfo={skill.skillInfo}
                            variant={TEXT_IMAGE_VARIANTS.SKILL}
                          />,
                          commaNumber(skill.damage),
                          commaNumber(skill.noOfHits),
                          <div key={`${skill.skillId}-highest`}>
                            {commaNumber(skill.highestDamage)} <i>vs.</i>{' '}
                            {getMonsterName(skill.highestMonsterName, skill.highestIsMvp)}
                          </div>,
                        ])}
                      />
                    ) : (
                      'N/A'
                    ),
                  ])}
                  className="w-full"
                />
              </TabContentWithSticky>
            ),
          },
          {
            id: 'monsters',
            label: 'Breakdown per Monster',
            content: (
              <TabContentWithSticky>
                <h2 className="text-slate-200">Breakdown Per Monster</h2>
                <DropdownSelect
                  select={mobMode.toString()}
                  options={[
                    { id: 0, value: '0', label: 'All Monsters' },
                    { id: 1, value: '1', label: 'MVP Monsters' },
                    { id: 2, value: '2', label: 'Normal Mobs' },
                  ]}
                  onChange={(e) => setMobMode(Number(e.target.value))}
                  id="mob-mode"
                />

                <Table
                  headers={[
                    '',
                    'Monster Name',
                    'Highest Burst',
                    <div key="breakdown-player-header">
                      <div className="text-center mb-1">Breakdown per player</div>
                      <NestedHeader
                        headers={[
                          { key: 'player-name', label: 'Player Name' },
                          { key: 'total-damage', label: 'Total Damage' },
                          { key: 'hit-count', label: 'No. of Hits' },
                          { key: 'highest-damage', label: 'Highest Damage' },
                        ]}
                        columnWidths={['30%', '25%', '15%', '35%']}
                      />
                    </div>,
                    <div key="breakdown-skill-header">
                      <div className="text-center mb-1">Breakdown per skill</div>
                      <NestedHeader
                        headers={[
                          { key: 'skill-name', label: 'Skill Name' },
                          { key: 'total-damage', label: 'Total Damage' },
                          { key: 'hit-count', label: 'No. of Hits' },
                        ]}
                        columnWidths={['50%', '30%', '20%']}
                      />
                    </div>,
                  ]}
                  enableVirtualization={!isMobile}
                  virtualColumnWeights={[1, 2, 2, 4, 3]}
                  virtualRowHeight={260}
                  virtualTableHeight={virtualTableHeight}
                  sortableColumns={[1, 2]}
                  sortValues={replayToDisplay.breakdownPerMonsterUnique.map((monster) => [
                    null,
                    getMonsterName(monster.name, monster.isMvp),
                    monster.highestDamage.damage,
                  ])}
                  rowClassNames={[
                    'align-middle text-center',
                    'align-middle',
                    'align-middle',
                    'align-top',
                    'align-top',
                  ]}
                  compact
                  rows={replayToDisplay.breakdownPerMonsterUnique
                    .filter((monster) => {
                      if (mobMode === 0) return true;
                      return monster.isMvp === (mobMode === 1);
                    })
                    .map((monster) => [
                      <Tooltip
                        key={monster.monsterId}
                        content={
                          <img
                            src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', monster.monsterId)}
                            alt={monster.name}
                            className="w-auto"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        }
                        placement={TOOLTIP_POSITION.BOTTOM}
                        className="mx-auto max-w-6 h-auto"
                      >
                        <img
                          src={MONSTER_IMAGE_URL.replace('PLACEHOLDER_TEXT', monster.monsterId)}
                          alt={monster.name}
                          className="mx-auto max-w-10 h-auto"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </Tooltip>,
                      <div key={`${monster.monsterId}-info`}>
                        <strong>{getMonsterName(monster.name, monster.isMvp)}</strong>
                        {` x ${monster.amount}`}
                        <br />
                        <i>received </i>
                        {commaNumber(monster.damage)}
                        <br />
                        <i>killed in </i>
                        {!Number.isNaN(monster.fightDuration.to - monster.fightDuration.from)
                          ? prettyMilliseconds(
                              Number(monster.fightDuration.to - monster.fightDuration.from),
                              {
                                subSecondsAsDecimals: true,
                              }
                            )
                          : 'N/A'}
                      </div>,
                      monster.highestDamage.damage > 0 ? (
                        <div key={`${monster.monsterId}-highest`}>
                          {commaNumber(monster.highestDamage.damage)}
                          <br />
                          <TextImage
                            textBefore={<i>by</i>}
                            variant={TEXT_IMAGE_VARIANTS.JOB}
                            keyId={monster.highestDamage.jobId}
                            keyInfo={monster.highestDamage.playerName}
                            title={monster.highestDamage.jobName}
                            onTextClick={() => handleOpenModal(monster.highestDamage.playerId)}
                          />
                          <TextImage
                            textBefore={<i>using</i>}
                            variant={TEXT_IMAGE_VARIANTS.SKILL}
                            keyId={monster.highestDamage.skillId}
                            keyInfo={monster.highestDamage.skillName}
                          />
                        </div>
                      ) : (
                        'N/A'
                      ),
                      monster.playerDamages.length > 0 ? (
                        <Table
                          headers={[]}
                          columnWidths={['30%', '25%', '15%', '35%']}
                          rows={monster.playerDamages.map((player) => [
                            <TextImage
                              key={player.playerId}
                              variant={TEXT_IMAGE_VARIANTS.JOB}
                              keyId={player.jobId}
                              keyInfo={player.playerName}
                              title={player.jobName}
                              onTextClick={() => handleOpenModal(player.playerId)}
                            />,
                            commaNumber(player.damage),
                            commaNumber(player.noOfHitsUnique),
                            <div key={`${player.playerId}-highest`}>
                              {commaNumber(player.highestDamage.damage)}
                              <TextImage
                                textBefore={<i>using</i>}
                                variant={TEXT_IMAGE_VARIANTS.SKILL}
                                keyId={player.highestDamage.skillId}
                                keyInfo={player.highestDamage.skillName}
                              />
                            </div>,
                          ])}
                          className="my-0"
                          compact
                        />
                      ) : (
                        'N/A'
                      ),
                      monster.skillDamages.length > 0 ? (
                        <Table
                          headers={[]}
                          columnWidths={['50%', '30%', '20%']}
                          rows={monster.skillDamages.map((skill) => [
                            <TextImage
                              key={skill.skillId}
                              keyId={skill.skillId}
                              keyInfo={skill.skillInfo}
                              variant={TEXT_IMAGE_VARIANTS.SKILL}
                            />,
                            commaNumber(skill.damage),
                            commaNumber(skill.noOfHitsUnique),
                          ])}
                          className="my-0"
                          compact
                        />
                      ) : (
                        'N/A'
                      ),
                    ])}
                  className="w-full"
                />
              </TabContentWithSticky>
            ),
          },
          {
            id: 'skills',
            label: 'Support Skill Usage',
            content: (
              <TabContentWithSticky>
                <h2 className="text-slate-200">Support Skill Usage</h2>
                <Table
                  headers={[
                    'Skill Name',
                    'Total Usage Count',
                    'Top Spammer',
                    <div key="support-breakdown-header">
                      <div className="text-center mb-1">Breakdown per Player</div>
                      <NestedHeader
                        headers={[
                          { key: 'player-name', label: 'Player' },
                          { key: 'usage-count', label: 'Usage Count' },
                        ]}
                        columnWidths={['70%', '30%']}
                      />
                    </div>,
                  ]}
                  enableVirtualization={!isMobile}
                  virtualColumnWeights={[1, 1, 1, 1]}
                  virtualRowHeight={180}
                  virtualTableHeight={virtualTableHeight}
                  sortableColumns={[0, 1]}
                  sortValues={replayToDisplay.skillUsage.map((skill) => [
                    skill.skillInfo,
                    skill.skillUsageCount,
                  ])}
                  rowClassNames={['align-middle', 'align-middle', 'align-middle', 'align-top']}
                  rows={replayToDisplay.skillUsage.map((skill) => [
                    <TextImage
                      key={skill.skillId}
                      keyId={skill.skillId}
                      keyInfo={skill.skillInfo}
                      variant={TEXT_IMAGE_VARIANTS.SKILL}
                    />,
                    commaNumber(skill.skillUsageCount),

                    <TextImage
                      key={`${skill.skillId}-top`}
                      variant={TEXT_IMAGE_VARIANTS.JOB}
                      keyId={skill.highestSkillUsagePlayerJobId}
                      keyInfo={
                        skill.highestSkillUsagePlayerName
                          ? `${skill.highestSkillUsagePlayerName} (${commaNumber(skill.highestSkillUsageCount)}x)`
                          : 'N/A'
                      }
                      onTextClick={() => handleOpenModal(skill.highestSkillUsagePlayerId)}
                      title={skill.highestSkillUsagePlayerJobName}
                    />,

                    skill.playerSkills.length > 0 ? (
                      <Table
                        headers={[]}
                        columnWidths={['70%', '30%']}
                        rows={skill.playerSkills.map((playerSkill) => [
                          <TextImage
                            key={playerSkill.playerId}
                            keyId={playerSkill.jobId}
                            keyInfo={playerSkill.playerName}
                            variant={TEXT_IMAGE_VARIANTS.JOB}
                            title={playerSkill.jobName}
                            onTextClick={() => handleOpenModal(playerSkill.playerId)}
                          />,
                          commaNumber(playerSkill.skillUsageCount),
                        ])}
                        className="w-full"
                        compact
                      />
                    ) : (
                      'N/A'
                    ),
                  ])}
                  className="w-full"
                />
              </TabContentWithSticky>
            ),
          },
          {
            id: 'items',
            label: 'Item Usage',
            content: (
              <TabContentWithSticky>
                <h2 className="text-slate-200">Item Usage</h2>
                <Table
                  headers={[
                    'Item Name',
                    'Total Amount Used',
                    <div key="support-breakdown-header">
                      <div className="text-center mb-1">Breakdown per Player</div>
                      <NestedHeader
                        headers={[
                          { key: 'player-name', label: 'Player' },
                          { key: 'usage-count', label: 'Usage Count' },
                        ]}
                        columnWidths={['50%', '50%']}
                      />
                    </div>,
                  ]}
                  enableVirtualization={!isMobile}
                  virtualColumnWeights={[2, 2, 2]}
                  virtualRowHeight={180}
                  virtualTableHeight={virtualTableHeight}
                  sortableColumns={[0, 1]}
                  sortValues={replayToDisplay.itemBreakdown.map((item) => [
                    item.itemName,
                    item.totalAmount,
                  ])}
                  rowClassNames={['align-middle', 'align-middle']}
                  rows={replayToDisplay.itemBreakdown.map((item) => [
                    <TextImage
                      key={item.itemId}
                      keyId={item.itemId}
                      keyInfo={item.itemName}
                      variant={TEXT_IMAGE_VARIANTS.ITEM}
                    />,
                    commaNumber(item.totalAmount),
                    item.playerUsages.length > 0 ? (
                      <Table
                        headers={[]}
                        columnWidths={['50%', '30%']}
                        rows={item.playerUsages.map((playerUsage) => [
                          <TextImage
                            key={playerUsage.playerId}
                            keyId={playerUsage.jobId}
                            keyInfo={playerUsage.playerName}
                            variant={TEXT_IMAGE_VARIANTS.JOB}
                            title={playerUsage.jobName}
                            onTextClick={() => handleOpenModal(playerUsage.playerId)}
                          />,
                          commaNumber(playerUsage.itemUsageCount),
                        ])}
                        className="w-full"
                        compact
                      />
                    ) : (
                      'N/A'
                    ),
                  ])}
                  className="w-full"
                />
              </TabContentWithSticky>
            ),
          },
        ]}
      />
    </div>
  ) : (
    <HorizontalTabs
      tabs={[
        {
          id: 'summary',
          label: 'Summary',
          content: (
            <SkeletonLoader rows={Math.min(apiResponse?.players?.length ?? 0, 5)} columns={3} />
          ),
        },
        {
          id: 'players',
          label: 'Breakdown per Player',
          content: (
            <SkeletonLoader rows={Math.min(apiResponse?.players?.length ?? 0, 5)} columns={5} />
          ),
        },
        {
          id: 'monsters',
          label: 'Breakdown per Monster',
          content: (
            <SkeletonLoader rows={Math.min(apiResponse?.monsters?.length ?? 0, 10)} columns={4} />
          ),
        },
        {
          id: 'skills',
          label: 'Skill Usage',
          content: <SkeletonLoader rows={5} columns={4} />,
        },
      ]}
    />
  );
};

export default React.memo(ReplayBreakdown);
