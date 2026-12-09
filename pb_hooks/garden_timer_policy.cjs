function finalGardenPhaseBlocksCompletion(phase) {
    return Boolean(phase && phase !== 'resetting');
}

module.exports = { finalGardenPhaseBlocksCompletion: finalGardenPhaseBlocksCompletion };
