import { Sun, Cloud, CloudRain, MapPin } from 'lucide-react';
import { useWeatherData } from '../hooks/useDB';
import './WeatherWidget.css';

const WeatherWidget = () => {
  const weatherData = useWeatherData();
  const renderIcon = (iconStr) => {
    switch (iconStr) {
      case 'sun': return <Sun size={20} color="#ffc107" />;
      case 'cloud': return <Cloud size={20} color="#e2e8f0" />;
      case 'rain': return <CloudRain size={20} color="#93c5fd" />;
      default: return <Sun size={20} color="#ffc107" />;
    }
  };

  return (
    <div className="weather-widget">
      <div className="weather-location">
        <MapPin size={14} className="weather-pin" />
        <div className="weather-city-block">
          <span className="weather-city">{weatherData.city}</span>
          <span className="weather-cond">{weatherData.condition}</span>
        </div>
      </div>
      <div className="weather-info">
        {renderIcon(weatherData.icon)}
        <span className="weather-temp">{weatherData.temp}°C</span>
      </div>
    </div>
  );
};

export default WeatherWidget;
