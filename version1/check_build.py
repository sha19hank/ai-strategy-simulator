#!/usr/bin/env python
"""Quick integrity check for the Version 1 build."""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

print("\n" + "="*70)
print("BUILD INTEGRITY CHECK (VERSION 1)")
print("="*70)

# Check imports
try:
    from version1.env.market_env_multi_v1 import MarketEnvMultiV1
    print("[OK] MarketEnvMultiV1 imports successfully")
except Exception as e:
    print(f"[FAIL] MarketEnvMultiV1 import failed: {e}")
    sys.exit(1)

try:
    from version1.train import train_three_firms
    print("[OK] version1.train imports successfully")
except Exception as e:
    print(f"[FAIL] version1.train import failed: {e}")
    sys.exit(1)

try:
    from version1.agents.eval_tournament import load_models, run_tournament
    print("[OK] eval_tournament imports successfully")
except Exception as e:
    print(f"[FAIL] eval_tournament import failed: {e}")
    sys.exit(1)

# Test basic functionality
try:
    env = MarketEnvMultiV1(n_firms=3, max_steps=200, seed=42)
    obs, info = env.reset()
    actions = {'firm_0': [150, 10], 'firm_1': [150, 10], 'firm_2': [150, 10]}
    obs, rewards, term, trunc, info = env.step(actions)
    reward_vals = [f"{rewards[a]:.0f}" for a in ["firm_0", "firm_1", "firm_2"]]
    print("[OK] Environment runs successfully")
    print(f"   Rewards: {reward_vals}")
except Exception as e:
    print(f"[FAIL] Environment test failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("="*70)
print("[PASS] ALL CHECKS PASSED - READY FOR TRAINING")
print("="*70 + "\n")
