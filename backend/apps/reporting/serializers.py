"""Reporting response shaping (Phase 10).

`net_worth` (services.py) already returns a wire-ready payload — every money figure
is a signed decimal STRING (via valuation.money_str), so the net-worth endpoint needs
no DRF serializer to render it. This module is the home for the trend/export response
shaping added by 10-04/10-05; kept as an explicit placeholder so those plans extend
one known module rather than inventing a new one.
"""
