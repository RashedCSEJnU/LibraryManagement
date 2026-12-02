"""API route definitions.

Endpoint handlers live here. Populated in the CRUD commit.
"""
from flask import Blueprint

bp = Blueprint("api", __name__, url_prefix="/api")
