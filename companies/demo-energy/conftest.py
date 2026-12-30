"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_annulus_pressure_review.py",
    "tests/test_workflow_steps_contractor_prequalification_check.py",
    "tests/test_workflow_steps_daily_production_variance_report.py",
    "tests/test_workflow_steps_emissions_return_preparation.py",
    "tests/test_workflow_steps_equipment_failure_cause_draft.py",
    "tests/test_workflow_steps_field_production_return_preparation.py",
    "tests/test_workflow_steps_fiscal_meter_verification_review.py",
    "tests/test_workflow_steps_fuel_retail_site_reconciliation.py",
    "tests/test_workflow_steps_fuel_tank_replenishment_proposal.py",
    "tests/test_workflow_steps_incident_investigation_summary.py",
    "tests/test_workflow_steps_installation_shift_handover.py",
    "tests/test_workflow_steps_joint_venture_billing_check.py",
    "tests/test_workflow_steps_lifting_and_nomination_check.py",
    "tests/test_workflow_steps_maintenance_deferral_request_check.py",
    "tests/test_workflow_steps_management_of_change_review.py",
    "tests/test_workflow_steps_methane_leak_repair_follow_up.py",
    "tests/test_workflow_steps_permit_to_work_review.py",
    "tests/test_workflow_steps_pipeline_inspection_anomaly_review.py",
    "tests/test_workflow_steps_process_safety_event_classification.py",
    "tests/test_workflow_steps_produced_water_discharge_check.py",
    "tests/test_workflow_steps_production_allocation_reconciliation.py",
    "tests/test_workflow_steps_production_deferment_report.py",
    "tests/test_workflow_steps_pump_price_change_check.py",
    "tests/test_workflow_steps_safety_critical_maintenance_backlog_report.py",
    "tests/test_workflow_steps_safety_system_override_review.py",
    "tests/test_workflow_steps_shutdown_scope_review.py",
    "tests/test_workflow_steps_well_and_equipment_integrity_check.py",
    "tests/test_workflow_steps_well_intervention_candidate_list.py",
    "tests/test_workflow_steps_well_test_validation.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_decisions_together.py": [
        "test_the_pages_count_the_operations_that_are_served"
    ],
    "tests/test_procedure_documents.py": [
        "test_every_procedure_is_in_its_document_word_for_word_as_the_hse_system_serves_it",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_gas_testing_procedure_copies_the_control_of_work_rule_word_for_word",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_is_one_file_for_each_of_the_twenty_four_procedures_and_no_other",
        "test_what_is_kept_on_purpose_is_in_the_documents_as_the_data_has_it"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
