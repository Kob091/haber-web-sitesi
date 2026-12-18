import { TrendingUp, TrendingDown } from 'lucide-react';
import { useMarketData } from '../hooks/useDB';
import './MarketTicker.css';

const MarketTicker = () => {
  const marketData = useMarketData();
  return (
    <div className="market-ticker-container">
      <div className="market-ticker">
        {[...marketData, ...marketData].map((item, idx) => (
          <div key={`${item.id}-${idx}`} className="market-item">
            <span className="market-label">{item.label}</span>
            {item.up ? (
              <TrendingUp className="market-icon text-success" size={14} />
            ) : (
              <TrendingDown className="market-icon text-danger" size={14} />
            )}
            <span className="market-value">{item.value}</span>
            <span className={`market-change ${item.up ? 'text-success' : 'text-danger'}`}>
              {item.change > 0 ? '+' : ''}{item.change}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default MarketTicker;
