"""Put this directory on sys.path so the flat v1 modules (pdf_extractor, ...) import."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
