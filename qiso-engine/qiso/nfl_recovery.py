"""Opt-in historical NFL recovery; never substitutes unverified live fixtures."""
from datetime import timedelta
from urllib.error import URLError
import logging
from .feeds import fetch_scoreboards
from .nfl_backup import normalize_finals, verify_overlap

def recover_day(day, as_of, backup_raw, verified_days, primary=fetch_scoreboards):
    try:
        return primary("nfl", day, day)
    except (URLError, TimeoutError, ValueError, KeyError, TypeError):
        if day >= as_of - timedelta(days=2) or day not in verified_days:
            raise
        fallback = normalize_finals(backup_raw, day)
        # Require a previously independently verified complete set for this date.
        verify_overlap(verified_days[day], fallback)
        logging.warning("NFL historical recovery from nflverse on %s", day)
        return fallback
