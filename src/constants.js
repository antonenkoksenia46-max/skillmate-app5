'use strict';

const SPECIALIZATIONS = ['SMM', 'Таргетована реклама', 'Дизайн', 'Відео та монтаж', 'Копірайтинг'];
const CITIES = ['kyiv', 'lviv', 'other'];
const FORMATS = ['online', 'offline', 'hybrid'];
const EXPERIENCES = ['lt1', '1to3', 'gt3'];
const STATUSES = ['pending', 'published'];
const PRICE_FILTERS = ['lt30', 'mid', 'gt60'];

const CITY_LABELS = { kyiv: 'Київ', lviv: 'Львів', other: 'Інше' };
const FORMAT_LABELS = { online: 'онлайн', offline: 'офлайн', hybrid: 'гібридно' };

module.exports = {
  SPECIALIZATIONS, CITIES, FORMATS, EXPERIENCES, STATUSES, PRICE_FILTERS,
  CITY_LABELS, FORMAT_LABELS
};
