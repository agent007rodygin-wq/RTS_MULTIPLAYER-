import React from 'react';
import styles from './ResourceBar.module.css';
import { formatPopulationHud } from '../../../game/economy/populationHud.js';

interface ResourceBarProps {
  coinImageUrl: string;
  populationImageUrl: string;
  rubyImageUrl: string;
  coins: number;
  maxCoins: number;
  workers: number;
  maxWorkers: number;
  rubies: number;
  onBuyRubies: () => void;
  onBuyCoins: () => void;
  onOpenBuildings: () => void;
}

const ResourceBar: React.FC<ResourceBarProps> = ({
  coinImageUrl,
  populationImageUrl,
  rubyImageUrl,
  coins,
  maxCoins,
  workers,
  maxWorkers,
  rubies,
  onBuyRubies,
  onBuyCoins,
  onOpenBuildings,
}) => {
  const population = formatPopulationHud(workers, maxWorkers);
  return (
    <div className={styles.bar}>

      {/* Gold */}
      <button type="button" className={styles.group} onClick={onBuyCoins} aria-label="Купить монеты за рубины" title="Купить монеты за рубины">
        <img data-coin-balance-target src={coinImageUrl} alt="" className={`${styles.icon} ${styles.iconCoin}`} />
        <span className={`${styles.text} ${styles.textGold}`}>
          <span data-coin-amount-target>{coins.toLocaleString()}</span> / {maxCoins.toLocaleString()}
        </span>
      </button>

      <span className={styles.separator} aria-hidden="true" />

      {/* Housing capacity and assigned workers */}
      <button type="button" className={styles.group} onClick={onOpenBuildings} aria-label={`${population.description} Открыть мои постройки`} title={population.description}>
        <img src={populationImageUrl} alt="" className={`${styles.icon} ${styles.iconPop}`} />
        <span className={`${styles.text} ${styles.textPop}`}>{population.housing}</span>
        <span className={`${styles.text} ${styles.textPopDetail}`}>{population.occupied}</span>
      </button>

      <span className={styles.separator} aria-hidden="true" />

      {/* Rubies */}
      <div className={styles.rubyGroup}>
        <img src={rubyImageUrl} alt="" aria-hidden="true" className={styles.iconRuby} />
        <button
          type="button"
          onClick={onBuyRubies}
          className={styles.rubyBtn}
          aria-label={`Рубины: ${rubies.toLocaleString()}. Открыть магазин рубинов`}
        >
          <span className={`${styles.text} ${styles.textRuby}`}>
            {rubies.toLocaleString()}
          </span>
        </button>

        <div className={styles.tooltip}>
          <div className={styles.tooltipInner}>
            <p className={styles.tooltipText}>
              {'Пока что рубины можно купить через личку в телеграмме вот мой линк\n@BTCtokenbanker напиши мне по поводу покупки рубинов'}
            </p>
            <div className={styles.tooltipActions}>
              <button type="button" onClick={onBuyRubies} className={styles.tooltipBtnBuy}>
                Купить Рубины!
              </button>
              <button type="button" disabled className={styles.tooltipBtnAd}>
                Посмотри рекламу и получи рубин
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
};

export default React.memo(ResourceBar);
