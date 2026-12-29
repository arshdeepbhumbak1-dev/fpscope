/*
 * FPScope calculator
 * Pure functions only: no DOM, no network. This makes the formula easy to test
 * and keeps all editable numbers in data/estimator-data.json.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FPScopeCalculator = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var RAM_OPTIONS = ["8", "16", "32"];
  var RESOLUTION_OPTIONS = ["1080p", "1440p", "4K"];
  var SETTINGS_OPTIONS = ["Low", "Medium", "High"];
  var EPSILON = 1e-9;

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function formatNumber(value, maxDecimals) {
    var digits = typeof maxDecimals === "number" ? maxDecimals : 2;
    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0
    });
  }

  /* ------------------------------------------------------------------ */
  /* Validation                                                         */
  /* ------------------------------------------------------------------ */

  function validateFactorGroup(group, expectedKeys, path, errors) {
    if (!isObject(group)) {
      errors.push(path + " is missing. It must contain positive numbers for: " + expectedKeys.join(", ") + ".");
      return;
    }

    expectedKeys.forEach(function (key) {
      if (!(key in group)) {
        errors.push(path + ' is missing the "' + key + '" factor.');
      } else if (!isFiniteNumber(group[key]) || group[key] <= 0) {
        errors.push(path + '."' + key + '" must be a number greater than 0.');
      }
    });
  }

  function validateItemList(list, label, type, errors) {
    if (!Array.isArray(list) || list.length === 0) {
      errors.push('"' + label + '" must be a non-empty list.');
      return;
    }

    var seen = Object.create(null);
    list.forEach(function (item, index) {
      var where = label + "[" + index + "]";
      if (!isObject(item)) {
        errors.push(where + " must be an object.");
        return;
      }
      if (!isNonEmptyString(item.id)) {
        errors.push(where + ".id must be a non-empty string.");
      } else if (seen[item.id]) {
        errors.push('Duplicate id "' + item.id + '" in ' + label + ".");
      } else {
        seen[item.id] = true;
      }
      if (!isNonEmptyString(item.name)) {
        errors.push(where + ".name must be a non-empty string.");
      }

      if (type === "game") {
        if (!isFiniteNumber(item.referenceCpuLimit) || item.referenceCpuLimit <= 0) {
          errors.push('Game "' + (item.name || where) + '": referenceCpuLimit must be a number greater than 0.');
        }
        if (!isFiniteNumber(item.referenceGpuLimit) || item.referenceGpuLimit <= 0) {
          errors.push('Game "' + (item.name || where) + '": referenceGpuLimit must be a number greater than 0.');
        }
      } else if (!isFiniteNumber(item.score) || item.score <= 0) {
        errors.push((type === "cpu" ? "CPU" : "GPU") + ' "' + (item.name || where) + '": score must be a number greater than 0.');
      }
    });
  }

  function validateData(data) {
    var errors = [];

    if (!isObject(data)) {
      return ["The data file must contain a JSON object."];
    }

    if (!isObject(data.meta)) {
      errors.push("meta is missing or is not an object.");
    } else {
      if (typeof data.meta.isPlaceholder !== "boolean") {
        errors.push("meta.isPlaceholder must be true or false.");
      }
      if (!isObject(data.meta.reference)) {
        errors.push("meta.reference is missing. It must name the reference CPU, GPU and score (100).");
      } else {
        if (!isNonEmptyString(data.meta.reference.cpuId)) {
          errors.push("meta.reference.cpuId is missing.");
        }
        if (!isNonEmptyString(data.meta.reference.gpuId)) {
          errors.push("meta.reference.gpuId is missing.");
        }
        if (data.meta.reference.score !== 100) {
          errors.push("meta.reference.score must be 100.");
        }
      }
      if (!isObject(data.meta.defaults)) {
        errors.push("meta.defaults is missing. Add the default gameId, cpuId, gpuId, ram, resolution and settings.");
      }
    }

    if (!isObject(data.model)) {
      errors.push("model is missing or is not an object.");
    } else {
      if (!isFiniteNumber(data.model.rangePercent) || data.model.rangePercent < 0 || data.model.rangePercent > 100) {
        errors.push("model.rangePercent must be a number from 0 to 100.");
      }
      validateFactorGroup(data.model.ramFactors, RAM_OPTIONS, "model.ramFactors", errors);
      validateFactorGroup(data.model.resolutionFactors, RESOLUTION_OPTIONS, "model.resolutionFactors", errors);
      validateFactorGroup(data.model.settingsFactors, SETTINGS_OPTIONS, "model.settingsFactors", errors);

      if (!Array.isArray(data.model.ratings) || data.model.ratings.length === 0) {
        errors.push("model.ratings must be a non-empty list.");
      } else {
        var ratingIds = Object.create(null);
        var hasZeroTier = false;
        data.model.ratings.forEach(function (rating, index) {
          var where = "model.ratings[" + index + "]";
          if (!isObject(rating)) {
            errors.push(where + " must be an object.");
            return;
          }
          if (!isNonEmptyString(rating.id)) {
            errors.push(where + ".id must be a non-empty string.");
          } else if (ratingIds[rating.id]) {
            errors.push('Duplicate rating id "' + rating.id + '".');
          } else {
            ratingIds[rating.id] = true;
          }
          if (!isNonEmptyString(rating.label)) {
            errors.push(where + ".label must be a non-empty string.");
          }
          if (!isFiniteNumber(rating.minFps) || rating.minFps < 0) {
            errors.push(where + ".minFps must be a number of 0 or more.");
          } else if (rating.minFps === 0) {
            hasZeroTier = true;
          }
        });
        if (!hasZeroTier) {
          errors.push("model.ratings needs a lowest tier with minFps set to 0.");
        }
      }
    }

    validateItemList(data.games, "games", "game", errors);
    validateItemList(data.cpus, "cpus", "cpu", errors);
    validateItemList(data.gpus, "gpus", "gpu", errors);

    if (Array.isArray(data.games) && !data.games.some(function (game) { return isObject(game) && isNonEmptyString(game.id); })) {
      errors.push("games must contain at least one game with a valid id.");
    }
    if (Array.isArray(data.cpus) && !data.cpus.some(function (cpu) { return isObject(cpu) && isNonEmptyString(cpu.id); })) {
      errors.push("cpus must contain at least one CPU with a valid id.");
    }
    if (Array.isArray(data.gpus) && !data.gpus.some(function (gpu) { return isObject(gpu) && isNonEmptyString(gpu.id); })) {
      errors.push("gpus must contain at least one GPU with a valid id.");
    }

    // Cross-checks that only make sense once the basic lists exist.
    if (isObject(data.meta) && isObject(data.meta.reference) && Array.isArray(data.cpus) && Array.isArray(data.gpus)) {
      var refCpu = data.cpus.find(function (cpu) { return isObject(cpu) && cpu.id === data.meta.reference.cpuId; });
      var refGpu = data.gpus.find(function (gpu) { return isObject(gpu) && gpu.id === data.meta.reference.gpuId; });

      if (!refCpu) {
        errors.push('meta.reference.cpuId "' + data.meta.reference.cpuId + '" does not match any CPU id.');
      } else if (refCpu.score !== 100) {
        errors.push('Reference CPU "' + refCpu.name + '" must have score 100 (found ' + refCpu.score + ").");
      }

      if (!refGpu) {
        errors.push('meta.reference.gpuId "' + data.meta.reference.gpuId + '" does not match any GPU id.');
      } else if (refGpu.score !== 100) {
        errors.push('Reference GPU "' + refGpu.name + '" must have score 100 (found ' + refGpu.score + ").");
      }
    }

    if (isObject(data.meta) && isObject(data.meta.defaults) && Array.isArray(data.games) && Array.isArray(data.cpus) && Array.isArray(data.gpus) && isObject(data.model)) {
      var defaults = data.meta.defaults;
      if (!data.games.some(function (game) { return game.id === defaults.gameId; })) {
        errors.push('meta.defaults.gameId "' + defaults.gameId + '" does not match any game id.');
      }
      if (!data.cpus.some(function (cpu) { return cpu.id === defaults.cpuId; })) {
        errors.push('meta.defaults.cpuId "' + defaults.cpuId + '" does not match any CPU id.');
      }
      if (!data.gpus.some(function (gpu) { return gpu.id === defaults.gpuId; })) {
        errors.push('meta.defaults.gpuId "' + defaults.gpuId + '" does not match any GPU id.');
      }
      if (isObject(data.model.ramFactors) && !(String(defaults.ram) in data.model.ramFactors)) {
        errors.push('meta.defaults.ram "' + defaults.ram + '" is not one of the RAM keys (8, 16 or 32).');
      }
      if (isObject(data.model.resolutionFactors) && !(String(defaults.resolution) in data.model.resolutionFactors)) {
        errors.push('meta.defaults.resolution "' + defaults.resolution + '" is not one of: 1080p, 1440p, 4K.');
      }
      if (isObject(data.model.settingsFactors) && !(String(defaults.settings) in data.model.settingsFactors)) {
        errors.push('meta.defaults.settings "' + defaults.settings + '" is not one of: Low, Medium, High.');
      }
    }

    return errors;
  }

  /* ------------------------------------------------------------------ */
  /* Selection helpers                                                  */
  /* ------------------------------------------------------------------ */

  function createLookup(list) {
    var lookup = Object.create(null);
    list.forEach(function (item) {
      lookup[item.id] = item;
    });
    return lookup;
  }

  function getOptionLists(data) {
    return {
      games: data.games.slice().sort(function (a, b) {
        return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
      }),
      cpus: data.cpus.slice().sort(function (a, b) {
        return b.score - a.score || a.name.localeCompare(b.name, "en", { sensitivity: "base" });
      }),
      gpus: data.gpus.slice().sort(function (a, b) {
        return b.score - a.score || a.name.localeCompare(b.name, "en", { sensitivity: "base" });
      })
    };
  }

  function pickKey(keys, requested, fallback) {
    var first = String(requested === undefined || requested === null ? "" : requested);
    if (keys.indexOf(first) !== -1) {
      return first;
    }
    var second = String(fallback === undefined || fallback === null ? "" : fallback);
    if (keys.indexOf(second) !== -1) {
      return second;
    }
    return keys[0];
  }

  function resolveSelection(data, requested) {
    var query = isObject(requested) ? requested : {};
    var defaults = isObject(data.meta) && isObject(data.meta.defaults) ? data.meta.defaults : {};
    var games = createLookup(data.games);
    var cpus = createLookup(data.cpus);
    var gpus = createLookup(data.gpus);

    var game = games[query.gameId] || games[defaults.gameId] || data.games[0];
    var cpu = cpus[query.cpuId] || cpus[defaults.cpuId] || data.cpus[0];
    var gpu = gpus[query.gpuId] || gpus[defaults.gpuId] || data.gpus[0];

    var ramKeys = Object.keys(data.model.ramFactors);
    var resolutionKeys = Object.keys(data.model.resolutionFactors);
    var settingsKeys = Object.keys(data.model.settingsFactors);

    return {
      gameId: game.id,
      cpuId: cpu.id,
      gpuId: gpu.id,
      ram: pickKey(ramKeys, query.ram, defaults.ram),
      resolution: pickKey(resolutionKeys, query.resolution, defaults.resolution),
      settings: pickKey(settingsKeys, query.settings, defaults.settings)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Rating + range helpers                                             */
  /* ------------------------------------------------------------------ */

  function getRating(model, fps) {
    var sorted = model.ratings.slice().sort(function (a, b) { return a.minFps - b.minFps; });
    var match = sorted[0];
    for (var i = 0; i < sorted.length; i += 1) {
      if (fps >= sorted[i].minFps) {
        match = sorted[i];
      } else {
        break;
      }
    }
    return match;
  }

  function buildRange(midpoint, rangePercent) {
    var low = Math.max(0, Math.round(midpoint * (1 - rangePercent / 100)));
    var high = Math.round(midpoint * (1 + rangePercent / 100));
    if (high < low) {
      high = low;
    }
    if (rangePercent > 0 && high === low) {
      high = low + 1;
    }
    return { low: low, high: high };
  }

  function formatRange(range) {
    return range.low + "–" + range.high + " FPS";
  }

  /* ------------------------------------------------------------------ */
  /* Suggestion text                                                    */
  /* ------------------------------------------------------------------ */

  function byScoreAscending(a, b) {
    return a.score - b.score || a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  }

  function buildBottleneckSummary(cpuLimit, gpuLimit, bottleneck, gapPercent) {
    var cpuRounded = Math.round(cpuLimit);
    var gpuRounded = Math.round(gpuLimit);
    var part = bottleneck === "cpu" ? "CPU" : "GPU";

    if (gapPercent < 1) {
      return "The CPU and GPU limits are almost identical (≈ " + cpuRounded + " vs ≈ " + gpuRounded + " FPS). The " + part + " is marginally lower and is flagged as the bottleneck (exact ties go to the GPU).";
    }

    if (bottleneck === "gpu") {
      return "The GPU limit (≈ " + gpuRounded + " FPS) is " + Math.round(gapPercent) + "% lower than the CPU limit (≈ " + cpuRounded + " FPS), so the GPU sets the pace.";
    }

    return "The CPU limit (≈ " + cpuRounded + " FPS) is " + Math.round(gapPercent) + "% lower than the GPU limit (≈ " + gpuRounded + " FPS), so the CPU sets the pace.";
  }

  function buildRamNote(options) {
    var currentRam = options.ram;
    var ramFactor = options.ramFactor;
    var targetFactor = options.model.ramFactors["16"];

    if (!isFiniteNumber(targetFactor) || ramFactor >= targetFactor - EPSILON) {
      return "";
    }

    var boostedMid = options.limitingLimit * targetFactor;
    var boostedRange = buildRange(boostedMid, options.rangePercent);

    return "RAM note: " + currentRam + " GB applies a ×" + formatNumber(ramFactor, 2) + " factor. Moving to 16 GB changes the RAM factor to ×" + formatNumber(targetFactor, 2) + " and would raise this estimate to about " + formatRange(boostedRange) + " in this model.";
  }

  function buildSuggestion(options) {
    var data = options.data;
    var game = options.game;
    var cpu = options.cpu;
    var gpu = options.gpu;
    var resolution = options.resolution;
    var settings = options.settings;
    var cpuLimit = options.cpuLimit;
    var gpuLimit = options.gpuLimit;
    var cpuDenominator = game.referenceCpuLimit / 100;
    var gpuDenominator = game.referenceGpuLimit * options.resolutionFactor * options.settingsFactor / 100;
    var ramFactor = options.ramFactor;
    var rangePercent = options.rangePercent;

    var ramNote = buildRamNote({
      ram: options.ram,
      ramFactor: ramFactor,
      model: data.model,
      limitingLimit: options.limitingLimit,
      rangePercent: rangePercent
    });

    if (options.bottleneck === "gpu") {
      var fasterGpus = data.gpus.filter(function (item) {
        return item.score > gpu.score + EPSILON;
      }).sort(byScoreAscending);

      var targetGpuScore = gpuDenominator > 0 ? cpuLimit / gpuDenominator : Infinity;
      var gpuCandidate = fasterGpus.find(function (item) {
        return item.score >= targetGpuScore - EPSILON;
      });

      if (gpuCandidate) {
        return {
          title: "Upgrade the GPU",
          text: "The " + gpu.name + " (placeholder score " + formatNumber(gpu.score, 2) + ") is the limiter. A GPU around the " + gpuCandidate.name + " (placeholder score " + formatNumber(gpuCandidate.score, 2) + ") or faster should let your CPU reach about " + Math.round(cpuLimit) + " FPS at " + resolution + " " + settings + ".",
          ramNote: ramNote
        };
      }

      if (fasterGpus.length > 0) {
        var fastestGpu = fasterGpus[fasterGpus.length - 1];
        var fastestGpuLimit = fastestGpu.score * gpuDenominator;
        var fastestMid = Math.min(cpuLimit, fastestGpuLimit) * ramFactor;
        var fastestRange = buildRange(fastestMid, rangePercent);

        return {
          title: "Upgrade the GPU",
          text: "The " + gpu.name + " (placeholder score " + formatNumber(gpu.score, 2) + ") is the limiter. Even the fastest GPU in this list, the " + fastestGpu.name + " (placeholder score " + formatNumber(fastestGpu.score, 2) + "), would only lift this estimate to about " + formatRange(fastestRange) + " at " + resolution + " " + settings + ". Lower GPU-heavy settings for more.",
          ramNote: ramNote
        };
      }

      return {
        title: "Lower GPU load",
        text: "Your " + gpu.name + " is already the fastest GPU in this list, so there is no bigger GPU upgrade to suggest here. Lower the resolution or GPU-heavy settings to go beyond about " + formatRange({ low: options.low, high: options.high }) + ".",
        ramNote: ramNote
      };
    }

    var fasterCpus = data.cpus.filter(function (item) {
      return item.score > cpu.score + EPSILON;
    }).sort(byScoreAscending);

    var targetCpuScore = cpuDenominator > 0 ? gpuLimit / cpuDenominator : Infinity;
    var cpuCandidate = fasterCpus.find(function (item) {
      return item.score >= targetCpuScore - EPSILON;
    });

    if (cpuCandidate) {
      return {
        title: "Upgrade the CPU",
        text: "The " + cpu.name + " (placeholder score " + formatNumber(cpu.score, 2) + ") is the limiter. A CPU around the " + cpuCandidate.name + " (placeholder score " + formatNumber(cpuCandidate.score, 2) + ") or faster should lift the ceiling to match your GPU at about " + Math.round(gpuLimit) + " FPS at " + resolution + " " + settings + ".",
        ramNote: ramNote
      };
    }

    if (fasterCpus.length > 0) {
      var fastestCpu = fasterCpus[fasterCpus.length - 1];
      var fastestCpuLimit = fastestCpu.score * cpuDenominator;
      var fastestCpuMid = Math.min(fastestCpuLimit, gpuLimit) * ramFactor;
      var fastestCpuRange = buildRange(fastestCpuMid, rangePercent);

      return {
        title: "Upgrade the CPU",
        text: "The " + cpu.name + " (placeholder score " + formatNumber(cpu.score, 2) + ") is the limiter. This dataset tops out at the " + fastestCpu.name + " (placeholder score " + formatNumber(fastestCpu.score, 2) + "), which would lift this estimate to about " + formatRange(fastestCpuRange) + " at " + resolution + " " + settings + ". Lower CPU-heavy settings for more.",
        ramNote: ramNote
      };
    }

    return {
      title: "Lower CPU load",
      text: "Your " + cpu.name + " is already the fastest CPU in this list. Lower CPU-heavy settings (or move to a newer platform) to push past about " + formatRange({ low: options.low, high: options.high }) + " in this model.",
      ramNote: ramNote
    };
  }

  /* ------------------------------------------------------------------ */
  /* Main calculation                                                   */
  /* ------------------------------------------------------------------ */

  function calculateEstimate(data, requestedSelection) {
    var errors = validateData(data);
    if (errors.length > 0) {
      var error = new Error("Invalid data: " + errors.join(" "));
      error.name = "DataValidationError";
      error.errors = errors;
      throw error;
    }

    var selection = resolveSelection(data, requestedSelection);
    var game = data.games.find(function (item) { return item.id === selection.gameId; });
    var cpu = data.cpus.find(function (item) { return item.id === selection.cpuId; });
    var gpu = data.gpus.find(function (item) { return item.id === selection.gpuId; });

    var model = data.model;
    var cpuScoreFactor = cpu.score / 100;
    var gpuScoreFactor = gpu.score / 100;
    var resolutionFactor = model.resolutionFactors[selection.resolution];
    var settingsFactor = model.settingsFactors[selection.settings];
    var ramFactor = model.ramFactors[selection.ram];
    var rangePercent = model.rangePercent;

    // 1. Scale each game limit by the part's score (reference = 100).
    // 2. Resolution and settings reduce the GPU load limit; the CPU ceiling
    //    does not change with resolution or graphics preset in this model.
    var cpuLimit = game.referenceCpuLimit * cpuScoreFactor;
    var gpuLimit = game.referenceGpuLimit * gpuScoreFactor * resolutionFactor * settingsFactor;

    // 3. Lower adjusted limit sets the pace. Exact ties go to the GPU so the
    //    output always names a single bottleneck part.
    var bottleneck = cpuLimit < gpuLimit ? "cpu" : "gpu";
    var limitingLimit = Math.min(cpuLimit, gpuLimit);
    var higherLimit = Math.max(cpuLimit, gpuLimit);
    var gapPercent = higherLimit > 0 ? (1 - limitingLimit / higherLimit) * 100 : 0;

    // 4. Apply the RAM factor to the lower limit, then build the FPS range.
    var ramApplied = limitingLimit * ramFactor;
    var range = buildRange(ramApplied, rangePercent);
    var rating = getRating(model, ramApplied);

    var suggestion = buildSuggestion({
      data: data,
      game: game,
      cpu: cpu,
      gpu: gpu,
      ram: selection.ram,
      resolution: selection.resolution,
      settings: selection.settings,
      cpuLimit: cpuLimit,
      gpuLimit: gpuLimit,
      limitingLimit: limitingLimit,
      resolutionFactor: resolutionFactor,
      settingsFactor: settingsFactor,
      ramFactor: ramFactor,
      rangePercent: rangePercent,
      bottleneck: bottleneck,
      low: range.low,
      high: range.high
    });

    return {
      selection: selection,
      game: game,
      cpu: cpu,
      gpu: gpu,
      cpuLimit: cpuLimit,
      gpuLimit: gpuLimit,
      limitingLimit: limitingLimit,
      higherLimit: higherLimit,
      bottleneck: bottleneck,
      bottleneckLabel: bottleneck === "cpu" ? "CPU" : "GPU",
      gapPercent: gapPercent,
      cpuBarPercent: higherLimit > 0 ? (cpuLimit / higherLimit) * 100 : 0,
      gpuBarPercent: higherLimit > 0 ? (gpuLimit / higherLimit) * 100 : 0,
      factors: {
        cpuScore: cpu.score,
        gpuScore: gpu.score,
        cpuScoreFactor: cpuScoreFactor,
        gpuScoreFactor: gpuScoreFactor,
        resolution: resolutionFactor,
        settings: settingsFactor,
        ram: ramFactor,
        rangePercent: rangePercent
      },
      midpoint: ramApplied,
      low: range.low,
      high: range.high,
      rating: rating,
      bottleneckSummary: buildBottleneckSummary(cpuLimit, gpuLimit, bottleneck, gapPercent),
      suggestion: suggestion,
      placeholder: Boolean(data.meta.isPlaceholder)
    };
  }

  return {
    RAM_OPTIONS: RAM_OPTIONS,
    RESOLUTION_OPTIONS: RESOLUTION_OPTIONS,
    SETTINGS_OPTIONS: SETTINGS_OPTIONS,
    validateData: validateData,
    getOptionLists: getOptionLists,
    resolveSelection: resolveSelection,
    getRating: getRating,
    buildRange: buildRange,
    formatRange: formatRange,
    formatNumber: formatNumber,
    calculateEstimate: calculateEstimate
  };
});
