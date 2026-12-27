# Cycle blocked by zeros

Hold the draft. If the protected edge lies on a cycle yet has a single feasible count, a structural detour exists but the required shifts do not. One direction can demand subtracting from an empty cell. The reverse direction can hit another empty cell. Nonnegative counts rule both moves out.

Example. Follow the six hidden cells North Paper, North Glass, East Glass, East Wood, South Wood, South Paper. Their counts are 2, 0, 3, 4, 0, 3. Adding one to the first requires taking one from the second. Taking one from the first requires taking one from the fifth.

Test an additional mask with positive slack. Recompute both endpoints. Never change a recorded zero to make a demonstration pass.
