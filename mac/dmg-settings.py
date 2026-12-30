"""Finder layout in points. Keep the two centers aligned with dmg-background.swift."""

format = "UDZO"
files = [(defines["app"], "Visi-Sonor.app")]
symlinks = {"Applications": "/Applications"}
background = defines["background"]
window_rect = ((150, 100), (660, 430))
default_view = "icon-view"
icon_size = 100
text_size = 13
icon_locations = {"Visi-Sonor.app": (170, 190), "Applications": (490, 190)}
